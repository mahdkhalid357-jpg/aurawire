using AuraWire.API.Models;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace AuraWire.API.Data;

public class AppDbContext : IdentityDbContext<ApplicationUser>
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<Product> Products => Set<Product>();
    public DbSet<CartEntry> CartEntries => Set<CartEntry>();
    public DbSet<WishlistEntry> WishlistEntries => Set<WishlistEntry>();
    public DbSet<CustomerOrder> CustomerOrders => Set<CustomerOrder>();
    public DbSet<CustomerOrderLine> CustomerOrderLines => Set<CustomerOrderLine>();
    public DbSet<NewsletterSubscriber> NewsletterSubscribers => Set<NewsletterSubscriber>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder); // Required: preserves ASP.NET Identity tables

        builder.Entity<CartEntry>()
            .HasIndex(x => new { x.UserId, x.ProductId, x.Color }).IsUnique();
        builder.Entity<WishlistEntry>()
            .HasIndex(x => new { x.UserId, x.ProductId }).IsUnique();

        builder.Entity<CartEntry>()
            .HasOne<Product>().WithMany()
            .HasForeignKey(x => x.ProductId).OnDelete(DeleteBehavior.Cascade);
        builder.Entity<WishlistEntry>()
            .HasOne<Product>().WithMany()
            .HasForeignKey(x => x.ProductId).OnDelete(DeleteBehavior.Cascade);

        // Keep old order history even if an admin removes a product.
        builder.Entity<CustomerOrderLine>()
            .HasOne<Product>().WithMany()
            .HasForeignKey(x => x.ProductId).OnDelete(DeleteBehavior.SetNull);
        builder.Entity<CustomerOrderLine>()
            .HasOne(x => x.CustomerOrder).WithMany(x => x.Items)
            .HasForeignKey(x => x.CustomerOrderId).OnDelete(DeleteBehavior.Cascade);

        builder.Entity<CustomerOrder>()
            .HasIndex(x => new { x.UserId, x.CreatedAtUtc });

        builder.Entity<NewsletterSubscriber>()
            .HasIndex(x => x.Email).IsUnique();
    }
}
