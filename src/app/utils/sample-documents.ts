/** "Try a sample": an order, and the same order later, so that Compare has something to show. */
export const SAMPLE_DOCUMENTS = {
  left: {
    name: 'Sample order',
    text: `{
  "orderId": "ORD-20418",
  "status": "packed",
  "customer": { "name": "Ada Lovelace", "email": "ada@example.com" },
  "total": 184.5,
  "giftWrap": false,
  "items": [
    { "sku": "KB-101", "name": "Keyboard", "qty": 1, "price": 89 },
    { "sku": "MS-220", "name": "Wireless mouse", "qty": 1, "price": 39.5 },
    { "sku": "CB-015", "name": "USB-C cable", "qty": 2, "price": 8 }
  ]
}`,
  },
  right: {
    name: 'Sample order, updated',
    text: `{
  "orderId": "ORD-20418",
  "status": "shipped",
  "customer": { "name": "Ada Lovelace", "email": "ada@example.com" },
  "total": 192.5,
  "giftWrap": false,
  "items": [
    { "sku": "KB-101", "name": "Keyboard", "qty": 1, "price": 89 },
    { "sku": "CB-015", "name": "USB-C cable", "qty": 3, "price": 8 },
    { "sku": "HD-330", "name": "Headset", "qty": 1, "price": 47.5 }
  ],
  "trackingId": "TRK-88120"
}`,
  },
};
