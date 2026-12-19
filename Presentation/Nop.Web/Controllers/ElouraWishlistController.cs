using Microsoft.AspNetCore.Mvc;
using Nop.Core;
using Nop.Core.Domain.Orders;
using Nop.Services.Localization;
using Nop.Services.Orders;
using Nop.Services.Security;
using Nop.Web.Framework.Mvc;
using Nop.Web.Framework.Mvc.Filters;

namespace Nop.Web.Controllers;

// Removes a product from the current customer's default wishlist.
[AutoValidateAntiforgeryToken]
public class ElouraWishlistController : BasePublicController
{
    private readonly IWorkContext _workContext;
    private readonly IStoreContext _storeContext;
    private readonly IShoppingCartService _cart;
    private readonly IPermissionService _permissions;
    private readonly ILocalizationService _localization;

    public ElouraWishlistController(IWorkContext workContext, IStoreContext storeContext,
        IShoppingCartService cart, IPermissionService permissions, ILocalizationService localization)
    {
        _workContext = workContext;
        _storeContext = storeContext;
        _cart = cart;
        _permissions = permissions;
        _localization = localization;
    }

    [HttpPost]
    public async Task<IActionResult> Remove(int productId)
    {
        if (productId <= 0 || !await _permissions.AuthorizeAsync(StandardPermission.PublicStore.ENABLE_WISHLIST))
            return StatusCode(403);

        var customer = await _workContext.GetCurrentCustomerAsync();
        var store = await _storeContext.GetCurrentStoreAsync();
        var items = await _cart.GetShoppingCartAsync(customer, ShoppingCartType.Wishlist, store.Id, productId);

        // Let the customer choose on the wishlist page when there are multiple variants.
        if (items.Count > 1)
            return Json(new { success = false, requiresSelection = true });

        if (items.Count == 1)
            await _cart.DeleteShoppingCartItemAsync(items[0]);

        var remaining = await _cart.GetShoppingCartAsync(customer, ShoppingCartType.Wishlist, store.Id);
        var header = string.Format(await _localization.GetResourceAsync("Wishlist.HeaderQuantity"),
            remaining.Sum(item => item.Quantity));
        return Json(new { success = true, updatetopwishlistsectionhtml = header });
    }
}
