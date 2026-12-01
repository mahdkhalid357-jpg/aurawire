using System.ComponentModel.DataAnnotations;
using AuraWire.API.Data;
using AuraWire.API.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AuraWire.API.Controllers;

[ApiController]
[Authorize]
[Route("api/orders")]
public class OrdersController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly UserManager<ApplicationUser> _users;
    private static readonly string[] ValidStatuses = { "Confirmed", "Packed", "Shipped", "Delivered" };
    public OrdersController(AppDbContext db, UserManager<ApplicationUser> users)
    {
        _db = db;
        _users = users;
    }

    private static object ViewOrder(CustomerOrder o) => new
    {
        o.Id, o.CustomerName, o.Phone, o.Address, o.City,
        o.PaymentMethod, o.Total, o.Status, o.CreatedAtUtc,
        Items = o.Items.Select(i => new
        {
            i.ProductId, i.ProductName, i.Color, i.Quantity, i.UnitPrice
        }).ToList()
    };

    [HttpGet]
    public async Task<IActionResult> MyOrders()
    {
        var userId = _users.GetUserId(User);
        if (userId == null) return Unauthorized();
        var orders = await _db.CustomerOrders.AsNoTracking()
            .Include(o => o.Items).Where(o => o.UserId == userId)
            .OrderByDescending(o => o.CreatedAtUtc).ToListAsync();
        return Ok(orders.Select(ViewOrder));
    }

    // Places a database order only for the logged-in user, from their SERVER cart.
    [HttpPost]
    public async Task<IActionResult> PlaceOrder([FromBody] CheckoutRequest request)
    {
        var userId = _users.GetUserId(User);
        if (userId == null) return Unauthorized();

        // There is no payment gateway in this project. No pretend online charges.
        if (request.PaymentMethod != "Cash on Delivery")
            return BadRequest("Only Cash on Delivery is available. Online payment is not configured.");

        await using var transaction = await _db.Database.BeginTransactionAsync();
        var cart = await _db.CartEntries.Where(x => x.UserId == userId).ToListAsync();
        if (cart.Count == 0) return BadRequest("Cart is empty.");

        var productIds = cart.Select(x => x.ProductId).Distinct().ToList();
        var products = await _db.Products.AsNoTracking()
            .Where(p => productIds.Contains(p.Id)).ToDictionaryAsync(p => p.Id);
        if (productIds.Any(id => !products.ContainsKey(id)))
            return BadRequest("Some products are no longer available.");

        var required = cart.GroupBy(x => x.ProductId)
            .Select(g => new { ProductId = g.Key, Quantity = g.Sum(x => x.Quantity) }).ToList();
        if (required.Any(x => x.Quantity <= 0 || x.Quantity > products[x.ProductId].Stock))
            return BadRequest("Insufficient stock for one or more items.");

        var subtotal = cart.Sum(x => products[x.ProductId].Price * x.Quantity);
        var shipping = subtotal >= 6000m ? 0m : 250m;
        var order = new CustomerOrder
        {
            UserId = userId,
            CustomerName = request.CustomerName.Trim(),
            Phone = request.Phone.Trim(),
            Address = request.Address.Trim(),
            City = request.City.Trim(),
            PaymentMethod = "Cash on Delivery",
            Status = "Confirmed",
            Total = subtotal + shipping,
            Items = cart.Select(x => new CustomerOrderLine
            {
                ProductId = x.ProductId,
                ProductName = products[x.ProductId].Name,
                Color = x.Color,
                Quantity = x.Quantity,
                UnitPrice = products[x.ProductId].Price
            }).ToList()
        };

        // Atomic stock reductions protect against simultaneous checkouts.
        foreach (var item in required)
        {
            var changed = await _db.Products
                .Where(p => p.Id == item.ProductId && p.Stock >= item.Quantity)
                .ExecuteUpdateAsync(setters => setters
                    .SetProperty(p => p.Stock, p => p.Stock - item.Quantity));
            if (changed != 1) return Conflict("Stock changed. Refresh your cart and try again.");
        }

        _db.CustomerOrders.Add(order);
        _db.CartEntries.RemoveRange(cart);
        await _db.SaveChangesAsync();
        await transaction.CommitAsync();
        return Ok(ViewOrder(order));
    }

    [HttpGet("admin")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> AllOrders()
    {
        var orders = await _db.CustomerOrders.AsNoTracking()
            .Include(o => o.Items).OrderByDescending(o => o.CreatedAtUtc).ToListAsync();
        return Ok(orders.Select(ViewOrder));
    }

    [HttpPut("{id:int}/status")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> UpdateStatus(int id, [FromBody] UpdateOrderStatusRequest request)
    {
        if (!ValidStatuses.Contains(request.Status))
            return BadRequest("Status must be Confirmed, Packed, Shipped or Delivered.");
        var order = await _db.CustomerOrders.FindAsync(id);
        if (order is null) return NotFound();
        order.Status = request.Status;
        await _db.SaveChangesAsync();
        return Ok(new { order.Id, order.Status });
    }
}

public class CheckoutRequest
{
    [Required, MaxLength(120)] public string CustomerName { get; set; } = "";
    [Required, MaxLength(40)] public string Phone { get; set; } = "";
    [Required, MaxLength(300)] public string Address { get; set; } = "";
    [Required, MaxLength(100)] public string City { get; set; } = "";
    [Required] public string PaymentMethod { get; set; } = "Cash on Delivery";
}
public class UpdateOrderStatusRequest
{
    [Required] public string Status { get; set; } = "";
}
