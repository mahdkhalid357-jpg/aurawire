
using AuraWire.API.Data;
using AuraWire.API.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// Railway tells the app which port to use through the PORT variable.
var port = Environment.GetEnvironmentVariable("PORT");
if (!string.IsNullOrEmpty(port))
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

// 1. Controllers
builder.Services.AddControllers();

// 2. PostgreSQL Database
builder.Services.AddDbContext<AppDbContext>(options =>
{
    options.UseNpgsql(GetConnectionString(builder.Configuration));
});

// 3. ASP.NET Core Identity
builder.Services
    .AddIdentityApiEndpoints<ApplicationUser>(options =>
    {
        options.User.RequireUniqueEmail = true;

        options.Password.RequiredLength = 8;
        options.Password.RequireDigit = true;
        options.Password.RequireLowercase = true;
        options.Password.RequireUppercase = true;
        options.Password.RequireNonAlphanumeric = true;

        // Development only
        options.SignIn.RequireConfirmedEmail = false;
    })
    .AddRoles<IdentityRole>()
    .AddEntityFrameworkStores<AppDbContext>();

// 4. Authorization
builder.Services.AddAuthorization();

// 5. CORS for React (local dev + the deployed frontend from FRONTEND_URL, comma-separated)
var allowedOrigins = new List<string>
{
    "http://localhost:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    "http://localhost:4173",
};
var frontendUrl = builder.Configuration["FRONTEND_URL"];
if (!string.IsNullOrWhiteSpace(frontendUrl))
    allowedOrigins.AddRange(frontendUrl
        .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
        .Select(NormalizeOrigin)
        .Where(origin => origin.Length > 0));
Console.WriteLine($"CORS allowed origins: {string.Join(", ", allowedOrigins)}");

builder.Services.AddCors(options =>
{
    options.AddPolicy("AuraWireFrontend", policy =>
    {
        policy.WithOrigins(allowedOrigins.ToArray())
        .AllowAnyHeader()
        .AllowAnyMethod();
    });
});

// 6. OpenAPI
builder.Services.AddOpenApi();

// Ensure newly uploaded product photos can be served even on a fresh checkout
// that did not yet have a wwwroot folder when WebApplicationBuilder was created.
var webRoot = Path.Combine(builder.Environment.ContentRootPath, "wwwroot");
Directory.CreateDirectory(Path.Combine(webRoot, "uploads", "products"));
builder.Environment.WebRootFileProvider =
    new Microsoft.Extensions.FileProviders.PhysicalFileProvider(webRoot);

var app = builder.Build();

// Create/update the database tables, the admin account and starter products.
await SeedData.InitializeAsync(app.Services, app.Configuration);


// 7. Development con'figuration
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

// 8. Middleware
app.UseRouting();

app.UseCors("AuraWireFrontend");

// Uploaded product photographs are publicly readable; only Admins can upload.
app.UseStaticFiles();

app.UseAuthentication();

app.UseAuthorization();

// 9. Products API
app.MapControllers();

// 10. Identity Authentication APIs
app.MapGroup("/api/auth")
   .MapIdentityApi<ApplicationUser>();

// 11. Health Check
app.MapGet("/api/health", () =>
{
    return Results.Ok(new
    {
        status = "Running",
        application = "AuraWire.API",
        authentication = "Configured"
    });
});



app.MapGet("/api/auth/admin-status", () =>
{
    return Results.Ok(new
    {
        isAdmin = true,
        message = "Admin verified successfully"
    });
})
.RequireAuthorization(policy =>
    policy.RequireRole("Admin"));


// 12. Start API
app.Run();

// Turns values like "pretty-site.up.railway.app/" or "\"https://x.app\"" into "https://x.app".
static string NormalizeOrigin(string value)
{
    var origin = value.Trim().Trim('"', '\'').Trim().TrimEnd('/').ToLowerInvariant();
    if (origin.Length > 0 && !origin.StartsWith("http://") && !origin.StartsWith("https://"))
        origin = "https://" + origin;
    return origin;
}

// Railway's PostgreSQL provides DATABASE_URL (postgresql://user:pass@host:port/db).
// Locally we use ConnectionStrings:DefaultConnection (user-secrets / appsettings).
static string GetConnectionString(IConfiguration config)
{
    var url = config["DATABASE_URL"];
    if (string.IsNullOrWhiteSpace(url))
        return config.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("No database connection string configured.");

    var uri = new Uri(url);
    var credentials = uri.UserInfo.Split(':', 2);
    return new Npgsql.NpgsqlConnectionStringBuilder
    {
        Host = uri.Host,
        Port = uri.Port > 0 ? uri.Port : 5432,
        Username = Uri.UnescapeDataString(credentials[0]),
        Password = credentials.Length > 1 ? Uri.UnescapeDataString(credentials[1]) : "",
        Database = uri.AbsolutePath.TrimStart('/'),
    }.ConnectionString;
}
