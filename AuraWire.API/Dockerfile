# Build the API
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY AuraWire.API.csproj .
RUN dotnet restore
COPY . .
RUN dotnet publish -c Release -o /app/publish --no-restore

# Run the API
FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app/publish .
# Uploaded product photos are stored here; mount a Railway volume at /app/wwwroot/uploads
RUN mkdir -p /app/wwwroot/uploads/products
ENV ASPNETCORE_ENVIRONMENT=Production
ENTRYPOINT ["dotnet", "AuraWire.API.dll"]
