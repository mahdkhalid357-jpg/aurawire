using System.ComponentModel.DataAnnotations;
using AuraWire.API.Data;
using AuraWire.API.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AuraWire.API.Controllers;

// All endpoints use the server-authenticated user's Identity ID, not a client-supplied user ID.
[ApiController]
[Authorize]
public class ShoppingController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly UserManager<ApplicationUser> _users;
    public ShoppingController(AppDbContext db, UserManager<ApplicationUser> users)
    {
        _db = db;
        _users = users;
    }
    private string? UserId => _users.GetUserId(User);

    // GET /api/cart -> [{ id: productId, color, qty }]
    [HttpGet("api/cart")]
    public async Task<IActionResult> GetCart()
    {
        var userId = UserId;
        if (userId is null) return Unauthorized();
        var entries = await _db.CartEntries.AsNoTracking()
            .Where(x => x.UserId == userId)
            .OrderBy(x => x.Id)
            .Select(x => new { id = x.ProductId, color = x.Color, qty = x.Quantity })
            .ToListAsync();
        return Ok(entries);
    }

    // PUT /api/cart { productId, color, quantity }  (quantity 0 removes)
    [HttpPut("api/cart")]
    public async Task<IActionResult> SetCartItem([FromBody] SetCartRequest request)
    {
        var userId = UserId;
        if (userId is null) return Unauthorized();
        var color = request.Color.Trim();
        var product = await _db.Products.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == request.ProductId);
        if (product is null) return NotFound("Product not found.");

        var entry = await _db.CartEntries.FirstOrDefaultAsync(x =>
            x.UserId == userId && x.ProductId == request.ProductId && x.Color == color);
        if (request.Quantity == 0)
        {
            if (entry != null) _db.CartEntries.Remove(entry);
        }
        else
        {
            // Stock is per product, including different color selections.
            var otherQuantity = await _db.CartEntries.AsNoTracking()
                .Where(x => x.UserId == userId && x.ProductId == request.ProductId && x.Color != color)
                .SumAsync(x => (int?)x.Quantity) ?? 0;
            if (otherQuantity + request.Quantity > product.Stock)
                return BadRequest("Requested quantity exceeds available stock.");
            if (entry is null)
            {
                _db.CartEntries.Add(new CartEntry
                {
                    UserId = userId, ProductId = request.ProductId,
                    Color = color, Quantity = request.Quantity
                });
            }
            else entry.Quantity = request.Quantity;
        }
        await _db.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("api/wishlist")]
    public async Task<IActionResult> GetWishlist()
    {
        var userId = UserId;
        if (userId is null) return Unauthorized();
        var ids = await _db.WishlistEntries.AsNoTracking()
            .Where(x => x.UserId == userId).Select(x => x.ProductId).ToListAsync();
        return Ok(ids);
    }

    [HttpPut("api/wishlist/{productId:int}")]
    public async Task<IActionResult> AddWishlist(int productId)
    {
        var userId = UserId;
        if (userId is null) return Unauthorized();
        if (!await _db.Products.AnyAsync(p => p.Id == productId)) return NotFound();
        if (!await _db.WishlistEntries.AnyAsync(x => x.UserId == userId && x.ProductId == productId))
        {
            _db.WishlistEntries.Add(new WishlistEntry { UserId = userId, ProductId = productId });
            await _db.SaveChangesAsync();
        }
        return NoContent();
    }

    [HttpDelete("api/wishlist/{productId:int}")]
    public async Task<IActionResult> RemoveWishlist(int productId)
    {
        var userId = UserId;
        if (userId is null) return Unauthorized();
        var entry = await _db.WishlistEntries.FirstOrDefaultAsync(x =>
            x.UserId == userId && x.ProductId == productId);
        if (entry != null)
        {
            _db.WishlistEntries.Remove(entry);
            await _db.SaveChangesAsync();
        }
        return NoContent();
    }
}

public class SetCartRequest
{
    [Range(1, int.MaxValue)] public int ProductId { get; set; }
    [Required, MaxLength(60)] public string Color { get; set; } = "Standard";
    [Range(0, 999)] public int Quantity { get; set; }
}
