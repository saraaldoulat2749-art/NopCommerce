using System.Numerics;
using SkiaSharp;

namespace Nop.Web.Infrastructure;

/// <summary>Small, orientation-aware fingerprint for matching copies of catalog photos.</summary>
public sealed record ElouraVisualFingerprint(int Width, int Height, byte[] Colors, ulong DifferenceHash)
{
    private const int GridSize = 24;
    private const long MaximumPixels = 25_000_000;

    public static ElouraVisualFingerprint Create(byte[] bytes)
    {
        if (bytes == null || bytes.Length == 0)
            return null;

        using var stream = new MemoryStream(bytes, writable: false);
        using var codec = SKCodec.Create(stream);
        if (codec == null || codec.Info.Width <= 0 || codec.Info.Height <= 0 ||
            (long)codec.Info.Width * codec.Info.Height > MaximumPixels)
            return null;

        using var bitmap = SKBitmap.Decode(codec);
        if (bitmap == null)
            return null;

        using var resized = CreateGrid(bitmap);
        if (resized == null)
            return null;

        using var oriented = new SKBitmap(GridSize, GridSize);
        using (var canvas = new SKCanvas(oriented))
        {
            canvas.Clear(SKColors.White);
            switch (codec.EncodedOrigin)
            {
                case SKEncodedOrigin.TopRight:
                    canvas.Translate(GridSize, 0);
                    canvas.Scale(-1, 1);
                    break;
                case SKEncodedOrigin.BottomRight:
                    canvas.Translate(GridSize, GridSize);
                    canvas.Scale(-1, -1);
                    break;
                case SKEncodedOrigin.BottomLeft:
                    canvas.Translate(0, GridSize);
                    canvas.Scale(1, -1);
                    break;
                case SKEncodedOrigin.LeftTop:
                    canvas.RotateDegrees(90);
                    canvas.Scale(1, -1);
                    break;
                case SKEncodedOrigin.RightTop:
                    canvas.Translate(GridSize, 0);
                    canvas.RotateDegrees(90);
                    break;
                case SKEncodedOrigin.RightBottom:
                    canvas.Translate(GridSize, GridSize);
                    canvas.RotateDegrees(90);
                    canvas.Scale(-1, 1);
                    break;
                case SKEncodedOrigin.LeftBottom:
                    canvas.Translate(0, GridSize);
                    canvas.RotateDegrees(270);
                    break;
            }
            canvas.DrawBitmap(resized, 0, 0, SKSamplingOptions.Default);
        }

        var colors = new byte[GridSize * GridSize * 3];
        for (var y = 0; y < GridSize; y++)
        for (var x = 0; x < GridSize; x++)
        {
            var pixel = oriented.GetPixel(x, y);
            var index = (y * GridSize + x) * 3;
            colors[index] = pixel.Red;
            colors[index + 1] = pixel.Green;
            colors[index + 2] = pixel.Blue;
        }

        int Luminance(int x, int y)
        {
            var index = (y * GridSize + x) * 3;
            return 299 * colors[index] + 587 * colors[index + 1] + 114 * colors[index + 2];
        }

        ulong hash = 0;
        for (var y = 0; y < 8; y++)
        for (var x = 0; x < 8; x++)
            if (Luminance(x * 3, y * 3 + 1) > Luminance(x * 3 + 2, y * 3 + 1))
                hash |= 1UL << (y * 8 + x);

        var rotated = codec.EncodedOrigin is SKEncodedOrigin.LeftTop or SKEncodedOrigin.RightTop
            or SKEncodedOrigin.RightBottom or SKEncodedOrigin.LeftBottom;
        return new ElouraVisualFingerprint(rotated ? bitmap.Height : bitmap.Width,
            rotated ? bitmap.Width : bitmap.Height, colors, hash);
    }

    private static SKBitmap CreateGrid(SKBitmap bitmap)
    {
        var sampling = new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.Linear);
        var current = bitmap;
        try
        {
            // Downsample in stages to retain detail consistently across full-size and thumbnail photos.
            while (current.Width > GridSize * 2 || current.Height > GridSize * 2)
            {
                var width = Math.Min(current.Width, Math.Max(GridSize, current.Width / 2));
                var height = Math.Min(current.Height, Math.Max(GridSize, current.Height / 2));
                var smaller = current.Resize(new SKImageInfo(width, height), sampling);
                if (smaller == null)
                    return null;
                if (current != bitmap)
                    current.Dispose();
                current = smaller;
            }
            return current.Resize(new SKImageInfo(GridSize, GridSize), sampling);
        }
        finally
        {
            if (current != bitmap)
                current.Dispose();
        }
    }

    /// <summary>Returns a distance only for close copies, avoiding unrelated color matches.</summary>
    public double? DistanceTo(ElouraVisualFingerprint other)
    {
        if (other == null)
            return null;

        var ratio = (Width / (double)Height) / (other.Width / (double)other.Height);
        if (ratio < 1 / 1.12 || ratio > 1.12)
            return null;

        var hashDistance = BitOperations.PopCount(DifferenceHash ^ other.DifferenceHash);
        long difference = 0;
        for (var i = 0; i < Colors.Length; i++)
            difference += Math.Abs(Colors[i] - other.Colors[i]);
        var colorDistance = difference / (double)Colors.Length;
        return hashDistance <= 16 && colorDistance <= 20 ? colorDistance + hashDistance * 0.5 : null;
    }
}
