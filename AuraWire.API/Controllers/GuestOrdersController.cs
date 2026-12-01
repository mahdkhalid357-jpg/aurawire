
using System.ComponentModel.DataAnnotations;
using AuraWire.API.Data;
using AuraWire.API.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AuraWire.API.Controllers;

[ApiController]
[AllowAnonymous]
[Route("api/orders/guest")]
public class GuestOrdersController : ControllerBase
{
    private readonly AppDbContext _db;

    public GuestOrdersController(AppDbContext db)
    {
        _db = db;
    }

    // POST /api/orders/guest
    [HttpPost]
    public async Task<IActionResult> PlaceGuestOrder(
        [FromBody] GuestCheckoutRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.CustomerName) ||
            string.IsNullOrWhiteSpace(request.Email) ||
            string.IsNullOrWhiteSpace(request.Phone) ||
            string.IsNullOrWhiteSpace(request.Address) ||
            string.IsNullOrWhiteSpace(request.City))
        {
            return BadRequest("Complete all delivery details.");
        }

        if (request.PaymentMethod != "Cash on Delivery")
        {
            return BadRequest(
                "Only Cash on Delivery is supported.");
        }

        if (request.Items == null ||
            request.Items.Count == 0 ||
            request.Items.Count > 30)
        {
            return BadRequest(
                "Cart must contain between 1 and 30 items.");
        }

        if (request.Items.Any(i =>
            i == null ||
            i.ProductId <= 0 ||
            i.Quantity < 1 ||
            i.Quantity > 30 ||
            string.IsNullOrWhiteSpace(i.Color)))
        {
            return BadRequest("Invalid cart items.");
        }

        // Combine duplicate product/colour entries.
        var lines = request.Items
            .GroupBy(x => new
            {
                x.ProductId,
                Color = x.Color.Trim()
            })
            .Select(g => new
            {
                g.Key.ProductId,
                g.Key.Color,
                Quantity = g.Sum(x => x.Quantity)
            })
            .ToList();

        var required = lines
            .GroupBy(x => x.ProductId)
            .Select(g => new
            {
                ProductId = g.Key,
                Quantity = g.Sum(x => x.Quantity)
            })
            .ToList();

        var productIds = required
            .Select(x => x.ProductId)
            .ToList();

        await using var transaction =
            await _db.Database.BeginTransactionAsync();

        // Fetch real products from SQL Server.
        var products = await _db.Products
            .AsNoTracking()
            .Where(p => productIds.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id);

        if (products.Count != productIds.Count)
        {
            return BadRequest(
                "One or more products are unavailable.");
        }

        if (required.Any(x =>
            x.Quantity > products[x.ProductId].Stock))
        {
            return BadRequest(
                "Insufficient stock for one or more products.");
        }

        // Never trust prices sent by the frontend.
        var subtotal = lines.Sum(x =>
            products[x.ProductId].Price * x.Quantity);

        var shipping = subtotal >= 6000m ? 0m : 250m;

        var order = new CustomerOrder
        {
            UserId = null,
            CustomerEmail = request.Email.Trim(),
            CustomerName = request.CustomerName.Trim(),
            Phone = request.Phone.Trim(),
            Address = request.Address.Trim(),
            City = request.City.Trim(),
            PaymentMethod = "Cash on Delivery",
            Status = "Confirmed",
            Total = subtotal + shipping,

            Items = lines.Select(x =>
                new CustomerOrderLine
                {
                    ProductId = x.ProductId,
                    ProductName = products[x.ProductId].Name,
                    Color = x.Color,
                    Quantity = x.Quantity,
                    UnitPrice = products[x.ProductId].Price
                }).ToList()
        };

        // Reduce stock atomically.
        foreach (var item in required)
        {
            var changed = await _db.Products
                .Where(p =>
                    p.Id == item.ProductId &&
                    p.Stock >= item.Quantity)
                .ExecuteUpdateAsync(setters =>
                    setters.SetProperty(
                        p => p.Stock,
                        p => p.Stock - item.Quantity));

            if (changed != 1)
            {
                return Conflict(
                    "Stock changed. Please retry checkout.");
            }
        }

        _db.CustomerOrders.Add(order);

        await _db.SaveChangesAsync();
        await transaction.CommitAsync();

        return Ok(new
        {
            order.Id,
            order.CustomerName,
            order.Phone,
            order.Address,
            order.City,
            order.PaymentMethod,
            order.Total,
            order.Status,
            order.CreatedAtUtc,

            Items = order.Items.Select(i => new
            {
                i.ProductId,
                i.ProductName,
                i.Color,
                i.Quantity,
                i.UnitPrice
            }).ToList()
        });
    }
}

public class GuestCheckoutRequest
{
    [Required, MaxLength(120)]
    public string CustomerName { get; set; } = "";

    [Required, EmailAddress, MaxLength(256)]
    public string Email { get; set; } = "";

    [Required, MaxLength(40)]
    public string Phone { get; set; } = "";

    [Required, MaxLength(300)]
    public string Address { get; set; } = "";

    [Required, MaxLength(100)]
    public string City { get; set; } = "";

    [Required]
    public string PaymentMethod { get; set; } = "Cash on Delivery";

    [Required]
    public List<GuestCheckoutItem> Items { get; set; } = new();
}

public class GuestCheckoutItem
{
    [Range(1, int.MaxValue)]
    public int ProductId { get; set; }

    [Required, MaxLength(60)]
    public string Color { get; set; } = "Standard";

    [Range(1, 30)]
    public int Quantity { get; set; }
}
