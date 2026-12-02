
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

    // ADMIN ONLY: PUT /api/products/1  (edit every field of a product)
    [Authorize(Roles = "Admin")]
    [HttpPut("{id:int}")]
    public async Task<ActionResult<Product>> UpdateProduct(
        int id,
        [FromBody] CreateProductRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name) ||
            string.IsNullOrWhiteSpace(request.Category))
        {
            return BadRequest("Name and category are required.");
        }

        var product = await _context.Products.FindAsync(id);
        if (product is null)
            return NotFound("Product not found.");

        product.Name = request.Name.Trim();
        product.Category = request.Category.Trim();
        product.Tagline = request.Tagline.Trim();
        product.Price = request.Price;
        product.OldPrice = request.OldPrice;
        product.Badge = string.IsNullOrWhiteSpace(request.Badge) ? null : request.Badge.Trim();
        product.Stock = request.Stock;
        product.Rating = request.Rating;
        product.Description = request.Description.Trim();
        product.Compatibility = request.Compatibility.Trim();
        // The picture is changed through upload-image; keep it unless a new URL is sent.
        if (!string.IsNullOrWhiteSpace(request.ImageUrl))
            product.ImageUrl = request.ImageUrl.Trim();

        await _context.SaveChangesAsync();
        return Ok(product);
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

    // ADMIN ONLY: POST /api/products/upload-image (multipart form: file, optional productId)
    // Saves the picture under wwwroot/uploads/products and returns its public URL.
    // When productId is given, that product's ImageUrl is switched to the new picture.
    [Authorize(Roles = "Admin")]
    [HttpPost("upload-image")]
    [RequestSizeLimit(MaxImageBytes + 64 * 1024)]
    public async Task<IActionResult> UploadImage(
        IFormFile? file,
        [FromForm] int? productId,
        [FromServices] IWebHostEnvironment env)
    {
        if (file is null || file.Length == 0)
            return BadRequest("Please choose a picture to upload.");
        if (file.Length > MaxImageBytes)
            return BadRequest("Picture must be smaller than 5 MB.");

        var extension = await DetectImageExtensionAsync(file);
        if (extension is null)
            return BadRequest("Only JPG, PNG or WebP pictures are supported.");

        Product? product = null;
        if (productId is not null)
        {
            product = await _context.Products.FindAsync(productId.Value);
            if (product is null)
                return NotFound("Product not found.");
        }

        var folder = Path.Combine(env.ContentRootPath, "wwwroot", "uploads", "products");
        Directory.CreateDirectory(folder);
        var fileName = $"{Guid.NewGuid():N}{extension}";
        await using (var stream = System.IO.File.Create(Path.Combine(folder, fileName)))
        {
            await file.CopyToAsync(stream);
        }

        var imageUrl = $"/uploads/products/{fileName}";

        if (product is not null)
        {
            var oldUrl = product.ImageUrl;
            product.ImageUrl = imageUrl;
            await _context.SaveChangesAsync();

            // Remove the previous uploaded picture so old files don't pile up.
            if (oldUrl.StartsWith("/uploads/products/"))
            {
                var oldPath = Path.Combine(folder, Path.GetFileName(oldUrl));
                if (System.IO.File.Exists(oldPath)) System.IO.File.Delete(oldPath);
            }
        }

        return Ok(new { imageUrl });
    }

    private const long MaxImageBytes = 5 * 1024 * 1024;

    // Checks the file's actual bytes, not just its name, so only real images are stored.
    private static async Task<string?> DetectImageExtensionAsync(IFormFile file)
    {
        var header = new byte[12];
        await using var stream = file.OpenReadStream();
        var read = await stream.ReadAsync(header);
        if (read >= 3 && header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF)
            return ".jpg";
        if (read >= 8 && header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47)
            return ".png";
        if (read >= 12 && header[0] == 'R' && header[1] == 'I' && header[2] == 'F' && header[3] == 'F'
            && header[8] == 'W' && header[9] == 'E' && header[10] == 'B' && header[11] == 'P')
            return ".webp";
        return null;
    }

    // ADMIN ONLY: DELETE /api/products/1
    [Authorize(Roles = "Admin")]
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteProduct(
        int id,
        [FromServices] IWebHostEnvironment env)
    {
        var product = await _context.Products.FindAsync(id);

        if (product is null)
            return NotFound("Product not found.");

        _context.Products.Remove(product);
        await _context.SaveChangesAsync();

        // Also remove the product's uploaded picture, if it had one.
        if (product.ImageUrl.StartsWith("/uploads/products/"))
        {
            var path = Path.Combine(env.ContentRootPath, "wwwroot", "uploads", "products",
                Path.GetFileName(product.ImageUrl));
            if (System.IO.File.Exists(path)) System.IO.File.Delete(path);
        }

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
