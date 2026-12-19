using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Caching.Memory;
using Nop.Core;
using Nop.Core.Domain.ArtificialIntelligence;
using Nop.Core.Domain.Catalog;
using Nop.Core.Domain.Orders;
using Nop.Core.Http;
using Nop.Services.Catalog;
using Nop.Services.ArtificialIntelligence;
using Nop.Services.Configuration;
using Nop.Services.Localization;
using Nop.Services.Media;
using Nop.Services.Security;
using Nop.Services.Stores;
using Nop.Web.Factories;
using Nop.Web.Infrastructure;
using Nop.Web.Framework.Mvc;
using Nop.Web.Framework.Mvc.Filters;
using Nop.Web.Framework.Mvc.Routing;

namespace Nop.Web.Controllers;

/// <summary>Searches the current store's public catalog for the Eloura assistant.</summary>
[AutoValidateAntiforgeryToken]
public class ElouraAssistantController : BasePublicController
{
    private readonly IProductService _products;
    private readonly IProductModelFactory _models;
    private readonly ILocalizationService _localization;
    private readonly ICategoryService _categories;
    private readonly IAclService _acl;
    private readonly IStoreMappingService _stores;
    private readonly IStoreContext _store;
    private readonly INopUrlHelper _urls;
    private readonly IPictureService _pictures;
    private readonly ILanguageService _languages;
    private readonly ISettingService _settings;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly IMemoryCache _memoryCache;

    public ElouraAssistantController(IProductService products, IProductModelFactory models,
        ILocalizationService localization, ICategoryService categories, IAclService acl,
        IStoreMappingService stores, IStoreContext store, INopUrlHelper urls, IPictureService pictures,
        ILanguageService languages, ISettingService settings, IHttpClientFactory httpClientFactory, IMemoryCache memoryCache)
    {
        _products = products;
        _models = models;
        _localization = localization;
        _categories = categories;
        _acl = acl;
        _stores = stores;
        _store = store;
        _urls = urls;
        _pictures = pictures;
        _languages = languages;
        _settings = settings;
        _httpClientFactory = httpClientFactory;
        _memoryCache = memoryCache;
    }

    private static string Normalize(string value)
    {
        value = WebUtility.HtmlDecode(Regex.Replace(value ?? "", "<[^>]+>", " "));
        value = Regex.Replace(value.ToLowerInvariant(), @"[\u064B-\u065F\u0670ـ]", "")
            .Replace('أ', 'ا').Replace('إ', 'ا').Replace('آ', 'ا').Replace('ى', 'ي').Replace('ة', 'ه');
        value = Regex.Replace(value, @"\bkey\s+chains?\b", "keychain");
        return Regex.Replace(value, @"[^\p{L}\p{N}]+", " ").Trim();
    }

    private static readonly Dictionary<string, string> Aliases = new()
    {
        ["قلاده"] = "necklace", ["قلادات"] = "necklace", ["سنسال"] = "necklace", ["سلسال"] = "necklace",
        ["سلسله"] = "necklace", ["عقد"] = "necklace", ["necklaces"] = "necklace",
        ["خاتم"] = "ring", ["خواتم"] = "ring", ["rings"] = "ring",
        ["سوار"] = "bracelet", ["اساور"] = "bracelet", ["bracelets"] = "bracelet",
        ["اقراط"] = "earrings", ["حلق"] = "earrings", ["earring"] = "earrings",
        ["مجوهرات"] = "jewelry", ["jewellery"] = "jewelry",
        ["زهري"] = "pink", ["زهريه"] = "pink", ["زهر"] = "pink", ["وردي"] = "pink", ["ورديه"] = "pink",
        ["اصفر"] = "yellow", ["صفراء"] = "yellow", ["صفرا"] = "yellow", ["صفر"] = "yellow",
        ["احمر"] = "red", ["حمراء"] = "red", ["حمرا"] = "red",
        ["اسود"] = "black", ["سوداء"] = "black", ["سودا"] = "black",
        ["ازرق"] = "blue", ["زرقاء"] = "blue", ["زرقا"] = "blue", ["زرق"] = "blue",
        ["اخضر"] = "green", ["خضراء"] = "green", ["خضرا"] = "green", ["خضر"] = "green",
        ["ابيض"] = "white", ["بيضاء"] = "white", ["بيضا"] = "white", ["بيض"] = "white",
        ["بنفسجي"] = "purple", ["بنفسجيه"] = "purple", ["نهدي"] = "purple", ["نهديه"] = "purple",
        ["ليلكي"] = "purple", ["violet"] = "purple", ["lavender"] = "purple",
        ["برتقالي"] = "orange", ["برتقاليه"] = "orange", ["بني"] = "brown", ["بنيه"] = "brown",
        ["ذهبي"] = "gold", ["ذهبيه"] = "gold", ["golden"] = "gold",
        ["فضي"] = "silver", ["فضيه"] = "silver", ["رمادي"] = "gray", ["رماديه"] = "gray", ["grey"] = "gray",
        ["شفاف"] = "clear", ["شفافه"] = "clear", ["transparent"] = "clear",
        ["جمشت"] = "amethyst", ["اوبال"] = "opal", ["كوارتز"] = "quartz",
        ["سترين"] = "citrine", ["سيترين"] = "citrine", ["زمرد"] = "emerald",
        ["زبرجد"] = "peridot", ["لازورد"] = "lapis", ["اكوامارين"] = "aquamarine",
        ["فيروز"] = "turquoise", ["فيروزي"] = "blue", ["فيروزيه"] = "blue",
        ["اليشم"] = "jade", ["يشم"] = "jade", ["عقيق"] = "agate",
        ["ميداليه"] = "keychain", ["ميداليات"] = "keychain", ["ميدالي"] = "keychain",
        ["keychains"] = "keychain", ["keyring"] = "keychain", ["keyrings"] = "keychain",
        ["مفاتيح"] = "keychain", ["key"] = "keychain",
        ["اكسسوار"] = "accessory", ["اكسسوارات"] = "accessory", ["اكسسورات"] = "accessory",
        ["اكسسواراته"] = "accessory", ["اكسسواراتها"] = "accessory",
        ["accessories"] = "accessory", ["شعر"] = "hair", ["hairpin"] = "hair", ["hairpins"] = "hair",
        ["مشبك"] = "clip", ["مشابك"] = "clip", ["barrette"] = "clip", ["barrettes"] = "clip",
        ["دبوس"] = "pin", ["دبابيس"] = "pin", ["pins"] = "pin", ["clips"] = "clip",
        ["لؤلؤ"] = "pearl", ["لولو"] = "pearl", ["pearl"] = "pearl", ["pearls"] = "pearl",
        ["تعليقه"] = "charm", ["تعليقات"] = "charm", ["charms"] = "charm",
        ["حقيبه"] = "bag", ["حقائب"] = "bag", ["هاتف"] = "phone", ["جوال"] = "phone",
        ["علامه"] = "bookmark", ["bookmarks"] = "bookmark", ["حبل"] = "lanyard"
    };

    private static readonly HashSet<string> StopWords = new()
    {
        "اعرض", "اعطيني", "عندك", "عندي", "عنديها", "بدي", "اريد", "اريدها", "شو", "في", "من",
        "المتجر", "موجود", "موجوده", "المتوفره", "بخرزه", "خرزه", "لون", "سعر", "سعرها", "كم", "عندكم", "عندي", "معكم",
        "لونها", "لونه", "بلون", "باللون", "اللون", "بالوان", "الوان", "اشوف", "بدور", "على",
        "علي", "عن", "ابحث", "لي", "شوف", "شوفي", "اعطيني", "حابب", "حابه",
        "لو", "سمحت", "ممكن", "ساعدني", "منتجات", "المنتجات", "معلومات", "معلوماته", "تفاصيل", "تفاصيله",
        "احكيلي", "احكي", "خبرني", "عن", "ماهي", "ما", "وصف", "وصفه", "سعرها", "عنها",
        "show", "me", "the", "a", "an", "tell", "about", "details", "describe", "information",
        "please", "have", "your", "store", "available", "price", "of", "find", "want", "products",
        "color", "colour", "colored", "coloured", "in", "with", "looking", "for", "some", "see",
        "منتج", "المنتج", "بمنتج", "بالمنتج", "منتجات", "المنتجات", "منتجاتك", "منتجاتكم", "منتجاتنا", "بالمنتجات",
        "بالبوردكت", "البوردكت", "بوردكت", "بالبرودكت", "البرودكت", "برودكت", "برودكتس",
        "بالستور", "الستور", "ستور", "بالمتجر", "متجر", "بالمحل", "المحل", "الي", "اللي",
        "item", "items", "product", "catalog", "list", "all", "what", "which", "do", "you", "is", "there", "are"
    };

    private static readonly HashSet<string> CatalogOverviewTerms = new()
    {
        "منتج", "المنتج", "منتجات", "المنتجات", "منتجاتك", "منتجاتكم", "منتجاتنا", "بمنتج", "بالمنتج", "بالمنتجات",
        "بالبوردكت", "البوردكت", "بوردكت", "بالبرودكت", "البرودكت", "برودكت", "برودكتس",
        "store", "shop", "catalog", "ستور", "الستور", "بالستور", "متجر", "المتجر", "بالمتجر", "المحل", "بالمحل",
        "product", "products", "item", "items", "list", "all"
    };

    // Some catalog stones identify the color even when the short description
    // uses a different wording (for example, "warm golden citrine").
    private static readonly Dictionary<string, string> CatalogStoneColors = new(StringComparer.Ordinal)
    {
        ["citrine"] = "yellow", ["amethyst"] = "purple", ["emerald"] = "green", ["peridot"] = "green",
        ["jade"] = "green", ["aventurine"] = "green", ["malachite"] = "green", ["sapphire"] = "blue",
        ["lapis"] = "blue", ["aquamarine"] = "blue", ["turquoise"] = "blue", ["ruby"] = "red",
        ["garnet"] = "red", ["carnelian"] = "orange"
    };

    private static readonly Dictionary<string, string[]> VisualProductTypeTerms = new(StringComparer.OrdinalIgnoreCase)
    {
        ["necklace"] = ["necklace", "pendant", "chain"],
        ["ring"] = ["ring"],
        ["bracelet"] = ["bracelet", "bangle"],
        ["earrings"] = ["earring", "earrings"],
        ["decor"] = ["decor", "decoration", "geode", "bookend", "sphere", "tree"],
        ["beauty tool"] = ["roller", "gua", "beauty", "tool"],
        ["accessory"] = ["accessory", "keychain", "hairpin", "clip", "pin"],
        ["gemstone"] = ["gemstone", "crystal", "geode", "stone"]
    };

    private static readonly Dictionary<string, string[]> VisualItemFormTerms = new(StringComparer.OrdinalIgnoreCase)
    {
        ["tree"] = ["tree", "bonsai"],
        ["geode"] = ["geode", "druzy"],
        ["sphere"] = ["sphere", "orb"],
        ["bookend"] = ["bookend"],
        ["heart"] = ["heart"],
        ["figurine"] = ["figurine", "statue", "sculpture"],
        ["cluster"] = ["cluster"],
        ["pyramid"] = ["pyramid"],
        ["pendant"] = ["pendant"],
        ["ring"] = ["ring"],
        ["bracelet"] = ["bracelet", "bangle"],
        ["earrings"] = ["earring", "earrings"],
        ["keychain"] = ["keychain", "keyring"],
        ["charm"] = ["charm"],
        ["roller"] = ["roller"],
        ["gua sha"] = ["gua", "sha"]
    };

    private static string Canonical(string token)
    {
        if (Aliases.TryGetValue(token, out var alias))
            return alias;
        foreach (var prefix in new[] { "وال", "بال", "لل", "ال", "ب", "و" })
            if (token.StartsWith(prefix, StringComparison.Ordinal) && token.Length > prefix.Length
                && Aliases.TryGetValue(token[prefix.Length..], out alias))
                return alias;
        return token;
    }

    private static int GetCategoryDepth(int categoryId, IReadOnlyDictionary<int, Category> categories)
    {
        var depth = 0;
        var visited = new HashSet<int>();
        while (categories.TryGetValue(categoryId, out var category) && category.ParentCategoryId > 0
            && visited.Add(categoryId))
        {
            depth++;
            categoryId = category.ParentCategoryId;
        }

        return depth;
    }

    private static IEnumerable<string> Terms(string text) =>
        Normalize(text).Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Where(t => !StopWords.Contains(t))
            .Select(Canonical)
            .Distinct();

    private static string PlainDescription(string value)
    {
        value = Regex.Replace(value ?? "", @"<(script|style)\b[^>]*>.*?</\1>", " ",
            RegexOptions.IgnoreCase | RegexOptions.Singleline);
        value = WebUtility.HtmlDecode(Regex.Replace(value, "<[^>]+>", " "));
        value = Regex.Replace(value, @"\s+", " ").Trim();
        return value.Length > 600 ? value[..600].TrimEnd() + "…" : value;
    }

    [HttpPost]
    public async Task<IActionResult> Search(string query)
    {
        return await SearchCatalogAsync(query, visualSearch: false);
    }

    [HttpPost]
    [RequestSizeLimit(5 * 1024 * 1024 + 64 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 5 * 1024 * 1024 + 64 * 1024)]
    public async Task<IActionResult> SearchByImage(IFormFile image, string language)
    {
        const long maxImageSize = 5 * 1024 * 1024;
        if (image == null || image.Length == 0)
            return BadRequest(new { message = "Choose an image first." });
        if (image.Length > maxImageSize)
            return BadRequest(new { message = "The image must be 5 MB or smaller." });

        var contentType = image.ContentType?.ToLowerInvariant();
        if (contentType is not ("image/jpeg" or "image/png" or "image/webp"))
            return BadRequest(new { message = "Use a JPG, PNG or WebP image." });

        await using var stream = image.OpenReadStream();
        var bytes = new byte[image.Length];
        await stream.ReadExactlyAsync(bytes);
        if (!HasValidImageSignature(bytes, contentType))
            return BadRequest(new { message = "The uploaded file is not a supported image." });

        // Match catalog photos locally before asking the provider to interpret the image.
        // This also works when the provider is disabled or misclassifies a product.
        var fingerprint = ElouraVisualFingerprint.Create(bytes);
        if (fingerprint == null)
            return BadRequest(new { message = "The image could not be decoded or is too large." });

        var store = await _store.GetCurrentStoreAsync();
        var localMatches = await FindCatalogPhotoMatchesAsync(fingerprint, store.Id);
        if (localMatches.Count > 0)
        {
            var languages = await _languages.GetAllLanguagesAsync(storeId: store.Id);
            var displayLanguage = languages.FirstOrDefault(l => l.UniqueSeoCode == (language == "ar" ? "ar" : "en"));
            return await PrepareProductResultsAsync(localMatches, displayLanguage?.Id);
        }

        var settings = await _settings.LoadSettingAsync<ArtificialIntelligenceSettings>(store.Id);
        if (!settings.Enabled || settings.ProviderType == ArtificialIntelligenceProviderType.DeepSeek ||
            (settings.ProviderType == ArtificialIntelligenceProviderType.ChatGpt && string.IsNullOrWhiteSpace(settings.ChatGptApiKey)) ||
            (settings.ProviderType == ArtificialIntelligenceProviderType.Gemini && string.IsNullOrWhiteSpace(settings.GeminiApiKey)))
            return StatusCode(StatusCodes.Status503ServiceUnavailable,
                new { message = "Image search needs an enabled ChatGPT or Gemini provider with its API key configured." });

        try
        {
            var attributes = await GetVisualSearchTermsAsync(bytes, contentType, settings);
            // A color alone is too broad (for example, a yellow necklace photo can
            // otherwise match yellow decor). Only return matches when the model can
            // identify the kind of item in the photo.
            if (string.IsNullOrWhiteSpace(attributes.ItemType) ||
                (attributes.ItemType == "decor" && string.IsNullOrWhiteSpace(attributes.ItemForm)))
                return Json(new { products = Array.Empty<object>() });

            var terms = string.Join(' ', new[] { attributes.ItemType, attributes.ItemForm, attributes.StoneColor, attributes.Stone }
                .Concat(attributes.StyleTerms).Where(term => !string.IsNullOrWhiteSpace(term)));
            return await SearchCatalogAsync(terms, visualSearch: true, useArabicOverride: language == "ar",
                visualAttributes: attributes);
        }
        catch (OperationCanceledException)
        {
            return StatusCode(StatusCodes.Status504GatewayTimeout,
                new { code = "timeout", message = "Image search took too long. Please try again." });
        }
        catch (ImageSearchProviderException exception)
        {
            return StatusCode(StatusCodes.Status502BadGateway, new { code = exception.Code });
        }
        catch (HttpRequestException)
        {
            return StatusCode(StatusCodes.Status502BadGateway,
                new { code = "network", message = "The image search service is unavailable right now." });
        }
        catch (JsonException)
        {
            return StatusCode(StatusCodes.Status502BadGateway,
                new { code = "invalid_response", message = "The image search service returned an unreadable response." });
        }
    }

    private sealed class ImageSearchProviderException(string code) : Exception
    {
        public string Code { get; } = code;
    }

    private sealed record VisualSearchAttributes(string ItemType, string ItemForm, string StoneColor, string Stone,
        string[] StyleTerms);

    private async Task<List<Product>> FindCatalogPhotoMatchesAsync(ElouraVisualFingerprint fingerprint, int storeId)
    {
        var matches = new List<(Product Product, double Distance)>();
        for (var page = 0; ; page++)
        {
            var products = await _products.SearchProductsAsync(pageIndex: page, pageSize: 100,
                storeId: storeId, visibleIndividuallyOnly: true);
            foreach (var product in products)
            {
                if (!await _acl.AuthorizeAsync(product) || !await _stores.AuthorizeAsync(product, storeId)
                    || !_products.ProductIsAvailable(product))
                    continue;

                double? bestDistance = null;
                foreach (var picture in await _pictures.GetPicturesByProductIdAsync(product.Id))
                {
                    // Cache only the derived fingerprint, never the uploaded photo or full image.
                    var candidate = await _memoryCache.GetOrCreateAsync($"eloura.visual.v1:{picture.Id}", async entry =>
                    {
                        entry.AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(10);
                        try
                        {
                            return ElouraVisualFingerprint.Create(await _pictures.LoadPictureBinaryAsync(picture));
                        }
                        catch (IOException)
                        {
                            return null;
                        }
                    });
                    var distance = fingerprint.DistanceTo(candidate);
                    if (distance.HasValue && (!bestDistance.HasValue || distance.Value < bestDistance.Value))
                        bestDistance = distance;
                }
                if (bestDistance.HasValue)
                    matches.Add((product, bestDistance.Value));
            }
            if (page + 1 >= products.TotalPages)
                break;
        }

        return matches.OrderBy(match => match.Distance).ThenBy(match => match.Product.DisplayOrder)
            .ThenBy(match => match.Product.Id).Take(6).Select(match => match.Product).ToList();
    }

    private static bool HasValidImageSignature(byte[] bytes, string contentType) => contentType switch
    {
        "image/jpeg" => bytes.Length >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF,
        "image/png" => bytes.Length >= 8 && bytes.AsSpan(0, 8).SequenceEqual(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }),
        "image/webp" => bytes.Length >= 12 && Encoding.ASCII.GetString(bytes, 0, 4) == "RIFF" &&
            Encoding.ASCII.GetString(bytes, 8, 4) == "WEBP",
        _ => false
    };

    private async Task<VisualSearchAttributes> GetVisualSearchTermsAsync(byte[] imageBytes, string contentType,
        ArtificialIntelligenceSettings settings)
    {
        const string prompt = "Analyze the main object in this product photo for a gemstone shop. Return only JSON with this exact shape: {\"itemType\":\"decor\",\"itemForm\":\"tree\",\"stoneColor\":\"pink\",\"stone\":\"unknown\",\"styleTerms\":[\"rose quartz\"]}. itemType must be exactly one of necklace, ring, bracelet, earrings, decor, beauty tool, accessory, gemstone, unknown. Classify the whole item, not just the material: a chain with a hanging gemstone is necklace; a gemstone tree is decor. itemForm must be exactly one of tree, geode, sphere, bookend, heart, figurine, cluster, pyramid, pendant, ring, bracelet, earrings, keychain, charm, roller, gua sha, unknown. Describe the item's visible shape/form, not its color or material. Be precise: a crystal tree is tree, a heart-shaped display is heart, and a dangling stone on a chain is pendant. stoneColor must be exactly one of red, orange, yellow, green, blue, purple, pink, white, black, brown, clear, unknown, and means the main gemstone color (not the metal). Use a stone name only when it is clearly identifiable from the photo; otherwise use unknown. Add at most two short visible style or metal terms. Never guess a specific stone from color alone. No prose or markdown.";
        var base64 = Convert.ToBase64String(imageBytes);
        using var client = _httpClientFactory.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(Math.Clamp(settings.RequestTimeout ?? 60, 10, 90));

        HttpRequestMessage request;
        if (settings.ProviderType == ArtificialIntelligenceProviderType.ChatGpt)
        {
            request = new HttpRequestMessage(HttpMethod.Post, ArtificialIntelligenceDefaults.ChatGptBaseApiUrl);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.ChatGptApiKey);
            request.Content = new StringContent(JsonSerializer.Serialize(new
            {
                model = ArtificialIntelligenceDefaults.ChatGptApiModel,
                max_output_tokens = 512,
                text = new { format = new { type = "json_object" } },
                input = new[]
                {
                    new
                    {
                        role = "user",
                        content = new object[]
                        {
                            new { type = "input_text", text = prompt },
                            new { type = "input_image", image_url = $"data:{contentType};base64,{base64}", detail = "low" }
                        }
                    }
                }
            }), Encoding.UTF8, "application/json");
        }
        else
        {
            request = new HttpRequestMessage(HttpMethod.Post, ArtificialIntelligenceDefaults.GeminiBaseApiUrl);
            request.Headers.TryAddWithoutValidation(ArtificialIntelligenceDefaults.GeminiApiKeyHeader, settings.GeminiApiKey);
            request.Content = new StringContent(JsonSerializer.Serialize(new
            {
                contents = new[]
                {
                    new
                    {
                        parts = new object[]
                        {
                            new { text = prompt },
                            new { inlineData = new { mimeType = contentType, data = base64 } }
                        }
                    }
                },
                generationConfig = new
                {
                    temperature = 0.1,
                    maxOutputTokens = 512,
                    responseMimeType = "application/json",
                    thinkingConfig = new { thinkingLevel = "low" }
                }
            }), Encoding.UTF8, "application/json");
        }

        using (request)
        using (var response = await client.SendAsync(request))
        {
            if (!response.IsSuccessStatusCode)
            {
                var code = response.StatusCode switch
                {
                    HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden => "credentials",
                    HttpStatusCode.TooManyRequests => "quota",
                    HttpStatusCode.NotFound => "model",
                    HttpStatusCode.BadRequest => "request",
                    _ => "provider"
                };
                throw new ImageSearchProviderException(code);
            }
            using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var generatedText = settings.ProviderType == ArtificialIntelligenceProviderType.ChatGpt
                ? ReadChatGptText(document.RootElement)
                : ReadGeminiText(document.RootElement);
            using var result = ParseVisualSearchResponse(generatedText);
            string ReadAttribute(string name) => TryGetPropertyIgnoreCase(result.RootElement, name, out var value)
                && value.ValueKind == JsonValueKind.String ? value.GetString()?.Trim() ?? string.Empty : string.Empty;
            var styleTerms = TryGetPropertyIgnoreCase(result.RootElement, "styleTerms", out var styleElement)
                && styleElement.ValueKind == JsonValueKind.Array
                    ? styleElement.EnumerateArray().Where(term => term.ValueKind == JsonValueKind.String)
                        .Select(term => term.GetString()?.Trim()).Where(term => !string.IsNullOrWhiteSpace(term))
                        .Take(2).Select(term => term!).ToArray()
                    : Array.Empty<string>();
            var itemType = ReadAttribute("itemType");
            itemType = Normalize(itemType);
            if (itemType is "pendant" or "chain" or "pendant necklace")
                itemType = "necklace";
            else if (itemType == "earring")
                itemType = "earrings";
            else if (itemType.Equals("unknown", StringComparison.OrdinalIgnoreCase)
                || !VisualProductTypeTerms.ContainsKey(itemType))
                itemType = string.Empty;
            var itemForm = Normalize(ReadAttribute("itemForm"));
            if (itemForm.Contains("tree", StringComparison.Ordinal) || itemForm.Contains("bonsai", StringComparison.Ordinal))
                itemForm = "tree";
            else if (itemForm.Contains("heart", StringComparison.Ordinal))
                itemForm = "heart";
            else if (itemForm.Contains("geode", StringComparison.Ordinal) || itemForm.Contains("druzy", StringComparison.Ordinal))
                itemForm = "geode";
            else if (itemForm.Equals("unknown", StringComparison.OrdinalIgnoreCase)
                || !VisualItemFormTerms.ContainsKey(itemForm))
                itemForm = string.Empty;
            var stoneColor = Normalize(ReadAttribute("stoneColor"));
            if (stoneColor.Equals("unknown", StringComparison.OrdinalIgnoreCase))
                stoneColor = string.Empty;
            var stone = Normalize(ReadAttribute("stone"));
            if (stone.Equals("unknown", StringComparison.OrdinalIgnoreCase))
                stone = string.Empty;
            return new VisualSearchAttributes(itemType, itemForm, stoneColor, stone, styleTerms);
        }
    }

    private static JsonDocument ParseVisualSearchResponse(string generatedText)
    {
        // Most providers honor JSON mode, but this also tolerates a short preamble
        // or a fenced response. Parse complete objects one by one instead of
        // combining the first and last braces, which can accidentally join examples
        // or unrelated text into invalid JSON.
        foreach (var json in ExtractJsonObjects(generatedText ?? string.Empty))
        {
            try
            {
                var document = JsonDocument.Parse(json);
                if (document.RootElement.ValueKind == JsonValueKind.Object &&
                    (TryGetPropertyIgnoreCase(document.RootElement, "itemType", out _) ||
                     TryGetPropertyIgnoreCase(document.RootElement, "stoneColor", out _)))
                    return document;

                document.Dispose();
            }
            catch (JsonException)
            {
                // Continue in case the response contains another complete JSON object.
            }
        }

        throw new JsonException("The image model did not return the expected product attributes.");
    }

    private static IEnumerable<string> ExtractJsonObjects(string text)
    {
        for (var start = 0; start < text.Length; start++)
        {
            if (text[start] != '{')
                continue;

            var depth = 0;
            var inString = false;
            var escaped = false;
            for (var end = start; end < text.Length; end++)
            {
                var character = text[end];
                if (inString)
                {
                    if (escaped)
                        escaped = false;
                    else if (character == '\\')
                        escaped = true;
                    else if (character == '"')
                        inString = false;
                    continue;
                }

                if (character == '"')
                    inString = true;
                else if (character == '{')
                    depth++;
                else if (character == '}' && --depth == 0)
                {
                    yield return text[start..(end + 1)];
                    start = end;
                    break;
                }
            }
        }
    }

    private static bool TryGetPropertyIgnoreCase(JsonElement element, string name, out JsonElement value)
    {
        if (element.ValueKind == JsonValueKind.Object)
        {
            foreach (var property in element.EnumerateObject())
            {
                if (property.Name.Equals(name, StringComparison.OrdinalIgnoreCase))
                {
                    value = property.Value;
                    return true;
                }
            }
        }

        value = default;
        return false;
    }

    private static string ReadChatGptText(JsonElement root)
    {
        if (!root.TryGetProperty("output", out var output))
            return string.Empty;
        foreach (var item in output.EnumerateArray())
        {
            if (!item.TryGetProperty("content", out var content))
                continue;
            foreach (var part in content.EnumerateArray())
                if (part.TryGetProperty("type", out var type) && type.GetString() == "output_text" &&
                    part.TryGetProperty("text", out var text))
                    return text.GetString() ?? string.Empty;
        }
        return string.Empty;
    }

    private static string ReadGeminiText(JsonElement root)
    {
        if (!root.TryGetProperty("candidates", out var candidates) || candidates.GetArrayLength() == 0 ||
            !candidates[0].TryGetProperty("content", out var content) || !content.TryGetProperty("parts", out var parts))
            return string.Empty;
        return string.Concat(parts.EnumerateArray()
            .Where(part => (!part.TryGetProperty("thought", out var thought) || thought.ValueKind != JsonValueKind.True) &&
                part.TryGetProperty("text", out var text) && text.ValueKind == JsonValueKind.String)
            .Select(part => part.GetProperty("text").GetString()));
    }

    private async Task<IActionResult> SearchCatalogAsync(string query, bool visualSearch, bool? useArabicOverride = null,
        VisualSearchAttributes visualAttributes = null)
    {
        query = (query ?? "").Trim();
        if (query.Length > 250)
            return BadRequest();

        var normalizedQueryTerms = Normalize(query).Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var asksForCatalogOverview = normalizedQueryTerms.Any(CatalogOverviewTerms.Contains);
        var terms = Terms(query).ToArray();
        if (terms.Length == 0 && !asksForCatalogOverview)
            return Json(new { products = Array.Empty<object>() });
        var isCatalogOverview = terms.Length == 0 && asksForCatalogOverview;

        var store = await _store.GetCurrentStoreAsync();
        var languages = await _languages.GetAllLanguagesAsync(storeId: store.Id);
        var useArabic = useArabicOverride ?? Regex.IsMatch(query, @"[\u0600-\u06FF]");
        var displayLanguage = languages.FirstOrDefault(l => l.UniqueSeoCode == (useArabic ? "ar" : "en"));
        var categories = (await _categories.GetAllCategoriesAsync(storeId: store.Id))
            .ToDictionary(c => c.Id);
        var requiredVisualTypeTerms = visualSearch && !string.IsNullOrWhiteSpace(visualAttributes?.ItemType)
            && VisualProductTypeTerms.TryGetValue(visualAttributes.ItemType, out var typeTerms)
                ? typeTerms.SelectMany(type => Terms(type)).ToHashSet(StringComparer.Ordinal)
                : new HashSet<string>(StringComparer.Ordinal);
        var requiredVisualColorTerms = visualSearch && !string.IsNullOrWhiteSpace(visualAttributes?.StoneColor)
            ? Terms(visualAttributes.StoneColor).ToHashSet(StringComparer.Ordinal)
            : new HashSet<string>(StringComparer.Ordinal);
        var requiredVisualFormTerms = visualSearch && !string.IsNullOrWhiteSpace(visualAttributes?.ItemForm)
            && VisualItemFormTerms.TryGetValue(visualAttributes.ItemForm, out var formTerms)
                ? formTerms.SelectMany(form => Terms(form)).ToHashSet(StringComparer.Ordinal)
                : new HashSet<string>(StringComparer.Ordinal);
        var requiredVisualStoneTerms = visualSearch && !string.IsNullOrWhiteSpace(visualAttributes?.Stone)
            ? Terms(visualAttributes.Stone).ToHashSet(StringComparer.Ordinal)
            : new HashSet<string>(StringComparer.Ordinal);
        var candidates = new List<(Product Product, int Score, int CategoryId)>();

        // Read in pages, respecting publication, store and customer ACLs.
        for (var page = 0; ; page++)
        {
            var products = await _products.SearchProductsAsync(pageIndex: page, pageSize: 100,
                storeId: store.Id, visibleIndividuallyOnly: true);
            foreach (var product in products)
            {
                if (!await _acl.AuthorizeAsync(product) || !await _stores.AuthorizeAsync(product, store.Id)
                    || !_products.ProductIsAvailable(product))
                    continue;

                var name = await _localization.GetLocalizedAsync(product, p => p.Name);
                var localizedNames = new List<string> { name, product.Name };
                var localizedDescriptions = new List<string> { product.ShortDescription };
                foreach (var language in languages)
                {
                    localizedNames.Add(await _localization.GetLocalizedAsync(product, p => p.Name, language.Id));
                    localizedDescriptions.Add(await _localization.GetLocalizedAsync(product, p => p.ShortDescription, language.Id));
                }
                var categoryNames = new List<string>();
                var categoryId = 0;
                var categoryDepth = -1;
                var categoryDisplayOrder = int.MaxValue;
                if (terms.Length > 0 || isCatalogOverview)
                {
                    foreach (var mapping in await _categories.GetProductCategoriesByProductIdAsync(product.Id))
                    {
                        if (!categories.TryGetValue(mapping.CategoryId, out var category)
                            || !await _acl.AuthorizeAsync(category))
                            continue;
                        var depth = GetCategoryDepth(mapping.CategoryId, categories);
                        if (depth > categoryDepth || depth == categoryDepth && mapping.DisplayOrder < categoryDisplayOrder)
                        {
                            categoryId = mapping.CategoryId;
                            categoryDepth = depth;
                            categoryDisplayOrder = mapping.DisplayOrder;
                        }
                        if (terms.Length == 0)
                            continue;
                        categoryNames.Add(await _localization.GetLocalizedAsync(category, c => c.Name));
                        categoryNames.Add(category.Name);
                        foreach (var language in languages)
                            categoryNames.Add(await _localization.GetLocalizedAsync(category, c => c.Name, language.Id));
                    }
                }
                var title = Terms(string.Join(" ", localizedNames)).ToHashSet(StringComparer.Ordinal);
                var searchable = Terms(string.Join(" ", localizedNames) + " " + string.Join(" ", localizedDescriptions)
                    + " " + string.Join(" ", categoryNames) + " " + product.Sku).ToHashSet(StringComparer.Ordinal);
                foreach (var term in title)
                {
                    if (CatalogStoneColors.TryGetValue(term, out var color))
                        searchable.Add(color);
                }

                // Text searches require every term. Image searches require the detected
                // product type and visible form, plus color and stone when recognized.
                var matchedTerms = terms.Where(searchable.Contains).ToArray();
                if ((!visualSearch && terms.Any(term => !searchable.Contains(term))) ||
                    (visualSearch && (matchedTerms.Length == 0 ||
                        (requiredVisualTypeTerms.Count > 0 && !searchable.Overlaps(requiredVisualTypeTerms)) ||
                        (requiredVisualFormTerms.Count > 0 && !searchable.Overlaps(requiredVisualFormTerms)) ||
                        (requiredVisualColorTerms.Count > 0 && !searchable.Overlaps(requiredVisualColorTerms)) ||
                        (requiredVisualStoneTerms.Count > 0 && !searchable.Overlaps(requiredVisualStoneTerms)))))
                    continue;

                var score = visualSearch
                    ? (requiredVisualTypeTerms.Count > 0 ? 10 : 0)
                        + (requiredVisualFormTerms.Count > 0 ? 14 : 0)
                        + (requiredVisualColorTerms.Count > 0 ? 8 : 0)
                        + (requiredVisualStoneTerms.Count > 0 ? 12 : 0)
                        + matchedTerms.Length + terms.Count(title.Contains) * 2
                    : terms.Count(title.Contains);
                candidates.Add((product, score, categoryId));
            }
            if (page + 1 >= products.TotalPages)
                break;
        }

        var orderedCandidates = candidates.OrderByDescending(c => c.Score)
            .ThenBy(c => c.Product.DisplayOrder).ThenBy(c => c.Product.Id).ToList();
        var ranked = new List<(Product Product, int Score, int CategoryId)>();
        if (isCatalogOverview)
        {
            var seenCategories = new HashSet<int>();
            var selectedIds = new HashSet<int>();
            foreach (var candidate in orderedCandidates)
            {
                if (candidate.CategoryId > 0 && seenCategories.Add(candidate.CategoryId))
                {
                    ranked.Add(candidate);
                    selectedIds.Add(candidate.Product.Id);
                    if (ranked.Count == 6)
                        break;
                }
            }

            foreach (var candidate in orderedCandidates)
            {
                if (ranked.Count == 6)
                    break;
                if (selectedIds.Add(candidate.Product.Id))
                    ranked.Add(candidate);
            }
        }
        else
            ranked = orderedCandidates.Take(6).ToList();
        var selected = ranked.Select(c => c.Product).ToList();
        return await PrepareProductResultsAsync(selected, displayLanguage?.Id);
    }

    private async Task<IActionResult> PrepareProductResultsAsync(List<Product> selected, int? displayLanguageId)
    {
        if (selected.Count == 0)
            return Json(new { products = Array.Empty<object>() });

        var models = await _models.PrepareProductOverviewModelsAsync(selected, productThumbPictureSize: 480);
        var results = new List<object>();
        foreach (var m in models)
        {
            var product = selected.First(p => p.Id == m.Id);
            var displayName = await _localization.GetLocalizedAsync(product, p => p.Name, displayLanguageId);
            var displayDescription = await _localization.GetLocalizedAsync(product, p => p.ShortDescription, displayLanguageId);
            if (string.IsNullOrWhiteSpace(displayDescription))
                displayDescription = await _localization.GetLocalizedAsync(product, p => p.FullDescription, displayLanguageId);
            string CartUrl(ShoppingCartType type) => Url.RouteUrl(NopRouteNames.Ajax.ADD_PRODUCT_TO_CART_CATALOG,
                new { productId = m.Id, shoppingCartTypeId = (int)type, quantity = 1 });
            var images = new List<string>();
            foreach (var picture in await _pictures.GetPicturesByProductIdAsync(m.Id))
            {
                var (imageUrl, _) = await _pictures.GetPictureUrlAsync(picture, 480);
                if (!string.IsNullOrWhiteSpace(imageUrl))
                    images.Add(imageUrl);
            }
            var primaryImage = m.PictureModels.FirstOrDefault()?.ImageUrl;
            if (images.Count == 0 && !string.IsNullOrWhiteSpace(primaryImage))
                images.Add(primaryImage);
            results.Add(new
            {
                id = m.Id,
                exactMatch = true,
                name = displayName,
                description = PlainDescription(displayDescription),
                sku = m.Sku,
                price = m.ProductPrice.HidePrices ? null : m.ProductPrice.Price,
                image = images.FirstOrDefault() ?? primaryImage,
                images,
                url = await _urls.RouteGenericUrlAsync<Product>(new { SeName = m.SeName }),
                canBuy = !m.ProductPrice.DisableBuyButton,
                canWish = !m.ProductPrice.DisableWishlistButton,
                cartUrl = CartUrl(ShoppingCartType.ShoppingCart),
                wishUrl = CartUrl(ShoppingCartType.Wishlist)
            });
        }
        return Json(new { products = results });
    }
}
