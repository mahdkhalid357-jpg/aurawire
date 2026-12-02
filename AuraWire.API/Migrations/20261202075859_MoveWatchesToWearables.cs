using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AuraWire.API.Migrations
{
    /// <inheritdoc />
    // Data-only migration: the starter smartwatches move from "Accessories" to the new "Wearables" category.
    public partial class MoveWatchesToWearables : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                """UPDATE "Products" SET "Category" = 'Wearables' WHERE "Name" IN ('Motion Watch', 'Pure Watch') AND "Category" = 'Accessories';""");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                """UPDATE "Products" SET "Category" = 'Accessories' WHERE "Name" IN ('Motion Watch', 'Pure Watch') AND "Category" = 'Wearables';""");
        }
    }
}
