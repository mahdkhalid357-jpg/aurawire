using System.ComponentModel.DataAnnotations;

namespace AuraWire.API.Models;

public class NewsletterSubscriber
{
    public int Id { get; set; }

    [Required, MaxLength(256)]
    public string Email { get; set; } = "";

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}
