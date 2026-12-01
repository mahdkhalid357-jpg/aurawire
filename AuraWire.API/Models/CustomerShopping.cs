using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace AuraWire.API.Models;

public class CartEntry
{
    public int Id { get; set; }
    [Required] public string UserId { get; set; } = "";
    public int ProductId { get; set; }
    [Required, MaxLength(60)] public string Color { get; set; } = "Standard";
    public int Quantity { get; set; }
}

public class WishlistEntry
{
    public int Id { get; set; }
    [Required] public string UserId { get; set; } = "";
    public int ProductId { get; set; }
}


public class CustomerOrder
{
    public int Id { get; set; }

    // Null means the customer checked out as a guest.
    public string? UserId { get; set; }

    [MaxLength(256)]
    public string? CustomerEmail { get; set; }

    [Required, MaxLength(120)]
    public string CustomerName { get; set; } = "";

    [Required, MaxLength(40)]
    public string Phone { get; set; } = "";

    [Required, MaxLength(300)]
    public string Address { get; set; } = "";

    [Required, MaxLength(100)]
    public string City { get; set; } = "";

    [Required, MaxLength(40)]
    public string PaymentMethod { get; set; } = "Cash on Delivery";

    [Required, MaxLength(20)]
    public string Status { get; set; } = "Confirmed";

    [Precision(18, 2)]
    public decimal Total { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public List<CustomerOrderLine> Items { get; set; } = new();
}


public class CustomerOrderLine
{
    public int Id { get; set; }
    public int CustomerOrderId { get; set; }
    public CustomerOrder CustomerOrder { get; set; } = null!;
    public int? ProductId { get; set; }
    [Required, MaxLength(150)] public string ProductName { get; set; } = "";
    [Required, MaxLength(60)] public string Color { get; set; } = "Standard";
    public int Quantity { get; set; }
    [Precision(18, 2)] public decimal UnitPrice { get; set; }
}
