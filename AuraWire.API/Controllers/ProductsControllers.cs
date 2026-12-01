
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using AuraWire.API.Data;
using AuraWire.API.Models;
using System.ComponentModel.DataAnnotations;

namespace AuraWire.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ProductsController : ControllerBase
{
    private readonly AppDbContext _context;

    public ProductsController(AppDbContext context)
    {
        _context = context;
    }

    // PUBLIC: GET /api/products
    [HttpGet]
    [AllowAnonymous]
    public async Task<ActionResult<IEnumerable<Product>>> GetProducts()
    {
        return await _context.Products
            .AsNoTracking()
            .OrderBy(p => p.Id)
            .ToListAsync();
    }

    // PUBLIC: GET /api/products/1
    [HttpGet("{id:int}")]
    [AllowAnonymous]
    public async Task<ActionResult<Product>> GetProduct(int id)
    {
        var product = await _context.Products
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == id);

        if (product is null)
            return NotFound("Product not found.");

        return Ok(product);
    }

    // ADMIN ONLY: POST /api/products
    [Authorize(Roles = "Admin")]
    [HttpPost]
    public async Task<ActionResult<Product>> CreateProduct(
        [FromBody] CreateProductRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name) ||
            string.IsNullOrWhiteSpace(request.Category))
        {
            return BadRequest("Name and category are required.");
        }

        var product = new Product
        {
            Name = request.Name.Trim(),
            Category = request.Category.Trim(),
            Tagline = request.Tagline,
            Price = request.Price,
            OldPrice = request.OldPrice,
            ImageUrl = request.ImageUrl,
            Badge = request.Badge,
            Stock = request.Stock,
            Rating = request.Rating,
            Description = request.Description,
            Compatibility = request.Compatibility
        };

        _context.Products.Add(product);
        await _context.SaveChangesAsync();

        return CreatedAtAction(
            nameof(GetProduct),
            new { id = product.Id },
            product
        );
    }

    // ADMIN ONLY: PUT /api/products/1/inventory
    [Authorize(Roles = "Admin")]
    [HttpPut("{id:int}/inventory")]
    public async Task<ActionResult<Product>> UpdateInventory(
        int id,
        [FromBody] UpdateInventoryRequest request)
    {
        var product = await _context.Products.FindAsync(id);

        if (product is null)
            return NotFound("Product not found.");

        product.Price = request.Price;
        product.Stock = request.Stock;

        await _context.SaveChangesAsync();

        return Ok(product);
    }

    // ADMIN ONLY: DELETE /api/products/1
    [Authorize(Roles = "Admin")]
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteProduct(int id)
    {
        var product = await _context.Products.FindAsync(id);

        if (product is null)
            return NotFound("Product not found.");

        _context.Products.Remove(product);
        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = "Product deleted successfully."
        });
    }
}

public class CreateProductRequest
{
    [Required, MaxLength(150)]
    public string Name { get; set; } = "";

    [Required, MaxLength(100)]
    public string Category { get; set; } = "";

    public string Tagline { get; set; } = "";

    [Range(typeof(decimal), "0.01", "999999999.99")]
    public decimal Price { get; set; }

    [Range(typeof(decimal), "0.01", "999999999.99")]
    public decimal? OldPrice { get; set; }

    public string ImageUrl { get; set; } = "";
    public string? Badge { get; set; }

    [Range(0, int.MaxValue)]
    public int Stock { get; set; }

    [Range(0, 5)]
    public double Rating { get; set; }

    public string Description { get; set; } = "";
    public string Compatibility { get; set; } = "";
}

public class UpdateInventoryRequest
{
    [Range(typeof(decimal), "0.01", "999999999.99")]
    public decimal Price { get; set; }

    [Range(0, int.MaxValue)]
    public int Stock { get; set; }
}
