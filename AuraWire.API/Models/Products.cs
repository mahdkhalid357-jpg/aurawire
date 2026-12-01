
using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace AuraWire.API.Models;

public class Product
{
    public int Id { get; set; }

    [Required]
    [MaxLength(150)]
    public string Name { get; set; } = "";

    [Required]
    [MaxLength(100)]
    public string Category { get; set; } = "";

    public string Tagline { get; set; } = "";

    [Precision(18, 2)]
    public decimal Price { get; set; }

    [Precision(18, 2)]
    public decimal? OldPrice { get; set; }

    public string ImageUrl { get; set; } = "";

    public string? Badge { get; set; }

    public int Stock { get; set; }

    public double Rating { get; set; }

    public string Description { get; set; } = "";

    public string Compatibility { get; set; } = "";
}
