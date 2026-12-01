
using AuraWire.API.Data;
using AuraWire.API.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// 1. Controllers
builder.Services.AddControllers();

// 2. PostgreSQL Database
builder.Services.AddDbContext<AppDbContext>(options =>
{
    options.UseNpgsql(
        builder.Configuration.GetConnectionString(
            "DefaultConnection"
        )
    );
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

// 5. CORS for React
builder.Services.AddCors(options =>
{
    options.AddPolicy("AuraWireFrontend", policy =>
    {
        policy.WithOrigins(
            "http://localhost:5173",
            "http://localhost:5174",
            "http://127.0.0.1:5173",
            "http://127.0.0.1:5174"
        )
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
