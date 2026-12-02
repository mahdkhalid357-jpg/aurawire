using System.ComponentModel.DataAnnotations;
using AuraWire.API.Data;
using AuraWire.API.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AuraWire.API.Controllers;

[ApiController]
[Route("api/newsletter")]
public class NewsletterController : ControllerBase
{
    private readonly AppDbContext _db;

    public NewsletterController(AppDbContext db)
    {
        _db = db;
    }

    // PUBLIC: POST /api/newsletter  { "email": "..." }
    [HttpPost]
    [AllowAnonymous]
    public async Task<IActionResult> Subscribe([FromBody] SubscribeRequest request)
    {
        var email = request.Email.Trim().ToLowerInvariant();

        // Subscribing twice is fine: just confirm again.
        if (!await _db.NewsletterSubscribers.AnyAsync(s => s.Email == email))
        {
            _db.NewsletterSubscribers.Add(new NewsletterSubscriber { Email = email });
            await _db.SaveChangesAsync();
        }

        return Ok(new { message = "You're subscribed." });
    }

    // ADMIN ONLY: GET /api/newsletter/count
    [HttpGet("count")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Count()
    {
        return Ok(new { count = await _db.NewsletterSubscribers.CountAsync() });
    }
}

public class SubscribeRequest
{
    [Required, EmailAddress, MaxLength(256)]
    public string Email { get; set; } = "";
}
