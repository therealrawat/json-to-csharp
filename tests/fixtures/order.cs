using System.Text.Json.Serialization;
public record OrderResponse
{
    [JsonPropertyName("order_id")]
    public Guid OrderId { get; init; }
    [JsonPropertyName("created_at")]
    public DateTime CreatedAt { get; init; }
    [JsonPropertyName("status")]
    public required string Status { get; init; }
    [JsonPropertyName("total")]
    public decimal Total { get; init; }
    [JsonPropertyName("customer")]
    public required Customer Customer { get; init; }
    [JsonPropertyName("items")]
    public required List<Item> Items { get; init; }
}
public record Customer
{
    [JsonPropertyName("id")]
    public int Id { get; init; }
    [JsonPropertyName("email")]
    public required string Email { get; init; }
    [JsonPropertyName("phone")]
    public string? Phone { get; init; }
}
public record Item
{
    [JsonPropertyName("sku")]
    public required string Sku { get; init; }
    [JsonPropertyName("qty")]
    public int Qty { get; init; }
    [JsonPropertyName("price")]
    public decimal Price { get; init; }
    [JsonPropertyName("discount")]
    public int? Discount { get; init; }
}
