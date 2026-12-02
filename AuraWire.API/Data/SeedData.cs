using AuraWire.API.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace AuraWire.API.Data;

// Runs once at startup: applies migrations, creates the admin account and
// fills an empty store with starter products. Safe to run on every start.
public static class SeedData
{
    public static async Task InitializeAsync(IServiceProvider services, IConfiguration config)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        await db.Database.MigrateAsync();
        await SeedAdminAsync(scope.ServiceProvider, config);

        if (!await db.Products.AnyAsync())
        {
            db.Products.AddRange(StarterProducts());
            await db.SaveChangesAsync();
        }
    }

    // Set ADMIN_EMAIL and ADMIN_PASSWORD (e.g. in Railway variables). On every start the admin
    // account is created if missing, and its password is reset to ADMIN_PASSWORD if it differs,
    // so the values in Railway always work (changing them + redeploying resets the login).
    private static async Task SeedAdminAsync(IServiceProvider services, IConfiguration config)
    {
        var email = ReadSetting(config, "ADMIN_EMAIL");
        var password = ReadSetting(config, "ADMIN_PASSWORD");
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
        {
            // Show which variable names the server can see (names only, never values) to help fix typos.
            var seen = Environment.GetEnvironmentVariables().Keys.Cast<string>()
                .Where(k => k.Contains("ADMIN", StringComparison.OrdinalIgnoreCase))
                .Select(k => $"'{k}'");
            Console.WriteLine("Admin seed skipped: " +
                (string.IsNullOrWhiteSpace(email) ? "ADMIN_EMAIL is missing or empty. " : "") +
                (string.IsNullOrWhiteSpace(password) ? "ADMIN_PASSWORD is missing or empty. " : "") +
                "Variables containing ADMIN: " + string.Join(", ", seen));
            return;
        }

        var roles = services.GetRequiredService<RoleManager<IdentityRole>>();
        var users = services.GetRequiredService<UserManager<ApplicationUser>>();

        if (!await roles.RoleExistsAsync("Admin"))
            await roles.CreateAsync(new IdentityRole("Admin"));

        var user = await users.FindByEmailAsync(email);
        if (user is null)
        {
            user = new ApplicationUser { UserName = email, Email = email, EmailConfirmed = true };
            var result = await users.CreateAsync(user, password);
            if (!result.Succeeded)
                throw new InvalidOperationException("Could not create admin: " +
                    string.Join(" ", result.Errors.Select(e => e.Description)));
            Console.WriteLine($"Admin account created: {email}");
        }
        else if (!await users.CheckPasswordAsync(user, password))
        {
            // Check the new password meets the rules before removing the old one.
            foreach (var validator in users.PasswordValidators)
            {
                var check = await validator.ValidateAsync(users, user, password);
                if (!check.Succeeded)
                {
                    Console.WriteLine("Admin password NOT reset - ADMIN_PASSWORD is too weak: " +
                        string.Join(" ", check.Errors.Select(e => e.Description)));
                    return;
                }
            }
            await users.RemovePasswordAsync(user);
            await users.AddPasswordAsync(user, password);
            Console.WriteLine($"Admin password reset from ADMIN_PASSWORD for {email}");
        }

        // Clear any "too many failed attempts" lock so the admin can sign in straight away.
        await users.SetLockoutEndDateAsync(user, null);
        await users.ResetAccessFailedCountAsync(user);

        if (!await users.IsInRoleAsync(user, "Admin"))
            await users.AddToRoleAsync(user, "Admin");
    }

    // Reads a setting, also accepting variable names with stray spaces or different letter case.
    private static string? ReadSetting(IConfiguration config, string name)
    {
        var value = config[name];
        if (string.IsNullOrWhiteSpace(value))
        {
            foreach (System.Collections.DictionaryEntry entry in Environment.GetEnvironmentVariables())
            {
                if (string.Equals(((string)entry.Key).Trim(), name, StringComparison.OrdinalIgnoreCase))
                {
                    value = entry.Value as string;
                    break;
                }
            }
        }
        return value?.Trim().Trim('"', '\'').Trim();
    }

    private static string Photo(string id) =>
        $"https://images.unsplash.com/{id}?auto=format&fit=crop&w=1000&q=85";

    private static Product P(string name, string category, string tagline, decimal price, decimal? oldPrice,
        string photo, string? badge, int stock, double rating, string compatibility, string description) => new()
    {
        Name = name, Category = category, Tagline = tagline, Price = price, OldPrice = oldPrice,
        ImageUrl = Photo(photo), Badge = badge, Stock = stock, Rating = rating,
        Compatibility = compatibility, Description = description,
    };

    private static IEnumerable<Product> StarterProducts() => new List<Product>
    {
        P("Studio One", "Audio", "Wireless over-ear headphones", 18999, 22999, "photo-1505740106531-4243f3831c78", "BESTSELLER", 40, 4.8,
          "Bluetooth 5.3 - works with iPhone, Samsung Galaxy and Google Pixel", "Rich, balanced sound with soft memory-foam cushions and up to 40 hours of battery life."),
        P("Halo Headphones", "Audio", "Noise-cancelling headphones", 24999, null, "photo-1618366712010-f4ae9c647dcb", "NEW", 25, 4.9,
          "Bluetooth 5.3 - iPhone, Samsung Galaxy, Google Pixel", "Active noise cancellation that quiets flights and offices, with a fold-flat design for travel."),
        P("Sunny Beat", "Audio", "Everyday wireless headphones", 8499, 9999, "photo-1505740420928-5e560c06d30e", "SALE", 60, 4.5,
          "Bluetooth - iPhone, Samsung Galaxy, Google Pixel", "Lightweight, comfortable and punchy. Perfect for the daily commute."),
        P("Retro Wire", "Audio", "Wired studio headphones", 6999, null, "photo-1484704849700-f032a568e944", null, 30, 4.6,
          "3.5mm jack - any device with a headphone port or adapter", "Brushed-metal ear cups and a leather headband for warm, detailed wired sound."),
        P("Pulse Buds", "Audio", "True wireless earbuds", 7999, 9499, "photo-1606220588913-b3aacb4d2f46", "SALE", 80, 4.6,
          "Bluetooth - iPhone, Samsung Galaxy, Google Pixel", "Pocket-sized charging case, touch controls and 24 hours of total playtime."),
        P("Echo Pods", "Audio", "Compact everyday earbuds", 5499, null, "photo-1600294037681-c80b4cb5b434", null, 90, 4.4,
          "Bluetooth - iPhone, Samsung Galaxy, Google Pixel", "A clean white design with quick pairing and clear calls."),
        P("Orbit Speaker", "Audio", "Smart home speaker set", 12999, 14999, "photo-1558089687-f282ffcbc126", null, 20, 4.5,
          "Wi-Fi and Bluetooth - iPhone, Samsung Galaxy, Google Pixel", "Room-filling sound and voice control for music, timers and smart home devices."),
        P("Motion Watch", "Wearables", "Smartwatch with fitness tracking", 21999, null, "photo-1546868871-7041f2a55e12", "NEW", 18, 4.7,
          "Works with iPhone and Samsung Galaxy", "Heart-rate, sleep and step tracking with smart notifications on your wrist."),
        P("Pure Watch", "Wearables", "Minimal white smartwatch", 15999, 17999, "photo-1523275335684-37898b6baf30", null, 22, 4.4,
          "Works with Samsung Galaxy and Google Pixel", "A clean, minimal watch face with a soft silicone strap for all-day wear."),
        P("MagDock", "Charging", "Magnetic wireless charger", 4999, null, "photo-1615526675159-e248c3021d3f", "BESTSELLER", 70, 4.7,
          "MagSafe iPhone 12 and newer; Qi phones including Samsung Galaxy and Google Pixel", "Snaps into place and charges up to 15W. A weighted base keeps it steady on your desk."),
        P("Night Charge", "Charging", "Wireless charging pad", 3499, 3999, "photo-1633381638729-27f730955c23", null, 65, 4.5,
          "Qi phones - iPhone 8 and newer, Samsung Galaxy, Google Pixel", "Slim pad with a soft glow ring that dims at night."),
        P("Volt 65W Charger", "Power", "USB-C fast wall charger", 4499, null, "photo-1583863788434-e58a36330cf0", null, 55, 4.6,
          "USB-C - iPhone 15, Samsung Galaxy, Google Pixel, laptops", "65W USB Power Delivery charges a phone or laptop quickly. Cable included."),
        P("Viper Grip Case", "Cases", "Textured protective case", 2999, null, "photo-1603313011101-320f26a4f6f6", "NEW", 45, 4.5,
          "iPhone 11 Pro and newer", "A textured, grippy finish with raised edges to protect the screen and camera."),
        P("Pod Shield Covers", "Cases", "Earbud case covers", 1499, 1999, "photo-1590658268037-6bf12165a8df", "SALE", 100, 4.3,
          "Popular earbud cases from Apple, Samsung and Google", "Shock-absorbing covers with a keyring clip to keep your earbud case safe."),
        P("Key65 Keyboard", "Accessories", "Compact mechanical keyboard", 11999, null, "photo-1625948515291-69613efd103f", null, 15, 4.8,
          "USB-C and Bluetooth - works with iPad, Mac, Windows and Android", "A 65% layout with satisfying keys and multi-device switching."),
        P("Arc Stand", "Accessories", "Aluminium laptop stand", 5999, 6999, "photo-1618410320928-25228d811631", null, 35, 4.6,
          "Laptops from 11 to 16 inches", "Raises your screen to eye level for a cleaner, more comfortable desk setup."),
    };
}
