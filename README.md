# GOV.UK Pay API Mock

A comprehensive AWS Lambda mock implementation of the [GOV.UK Pay API](https://docs.payments.service.gov.uk/api_reference/) for testing and development purposes.

## Features

- Complete mock implementation of GOV.UK Pay API endpoints
- AWS Lambda compatible with API Gateway integration
- AWS Secrets Manager for API key management
- AWS S3 for schema template storage
- TypeScript with full type definitions
- Comprehensive unit tests with Jest
- ESLint and Prettier for code quality
- GitHub Actions CI/CD pipeline

## API Endpoints

### Payments

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/v1/payments` | Create a payment |
| GET | `/v1/payments` | Search payments |
| GET | `/v1/payments/{paymentId}` | Get payment details |
| POST | `/v1/payments/{paymentId}/cancel` | Cancel a payment |
| POST | `/v1/payments/{paymentId}/capture` | Capture a delayed payment |
| GET | `/v1/payments/{paymentId}/events` | Get payment events |

### Refunds

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/v1/payments/{paymentId}/refunds` | Create a refund |
| GET | `/v1/payments/{paymentId}/refunds` | Get payment refunds |
| GET | `/v1/payments/{paymentId}/refunds/{refundId}` | Get refund details |
| GET | `/v1/refunds` | Search all refunds |

### Agreements (Recurring Payments)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/v1/agreements` | Create an agreement |
| GET | `/v1/agreements` | Search agreements |
| GET | `/v1/agreements/{agreementId}` | Get agreement details |
| POST | `/v1/agreements/{agreementId}/cancel` | Cancel an agreement |

### Disputes

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/v1/disputes` | Search disputes |

### MOTO (Mail Order/Telephone Order)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/v1/auth` | Authorise MOTO payment |

### Mock/Test Endpoints

These endpoints are for testing purposes only:

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/v1/mock/payments/{paymentId}/complete` | Simulate payment completion |
| POST | `/v1/mock/payments/{paymentId}/token` | Create one-time token for MOTO |
| POST | `/v1/mock/agreements/{agreementId}/activate` | Activate an agreement |

## Installation

```bash
npm install
```

## Configuration

Create a `.env` file based on `.env.example`:

```bash
cp .env.example .env
```

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `AWS_REGION` | AWS region | `eu-west-2` |
| `AWS_ACCESS_KEY_ID` | AWS access key (optional for local dev) | - |
| `AWS_SECRET_ACCESS_KEY` | AWS secret key (optional for local dev) | - |
| `SECRETS_MANAGER_SECRET_NAME` | Name of secret in Secrets Manager | `govuk-pay-mock/api-keys` |
| `S3_BUCKET_NAME` | S3 bucket for schema templates | `govuk-pay-mock-schemas` |
| `S3_SCHEMA_PREFIX` | Prefix for schema files in S3 | `schemas/` |
| `NODE_ENV` | Environment (development/test/production) | `development` |
| `LOG_LEVEL` | Logging level | `info` |
| `MOCK_DELAY_MS` | Artificial delay for responses | `0` |
| `ENABLE_VALIDATION` | Enable request validation | `true` |

## AWS Secrets Manager Configuration

Store your API keys in AWS Secrets Manager with the following JSON structure:

```json
{
  "apiKeys": [
    "live_api_key_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
  ],
  "testApiKeys": [
    "test_api_key_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
  ]
}
```

## Development

### Local Development Server

The easiest way to test the API locally is using the built-in Express server:

```bash
# Install dependencies
npm install

# Start the local server
npm run dev
```

The server will start at `http://localhost:3000` with a test API key pre-configured.

#### Quick Start

1. Start the server in one terminal:
   ```bash
   npm run dev
   ```

2. Test with curl in another terminal:
   ```bash
   # Create a payment
   curl -X POST http://localhost:3000/v1/payments \
     -H "Authorization: Bearer test_api_key_test_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx" \
     -H "Content-Type: application/json" \
     -d '{
       "amount": 14500,
       "reference": "ORDER-123",
       "description": "Test payment",
       "return_url": "https://example.com/complete"
     }'
   ```

3. Or run the automated API test suite:
   ```bash
   npm run test:api
   ```

#### Development with Auto-Reload

For development with automatic server restart on file changes:

```bash
npm run dev:watch
```

#### Test API Key

For local development, use this test API key:
```
test_api_key_test_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

### Build

```bash
npm run build
```

### Run Tests

```bash
npm test
```

### Lint

```bash
npm run lint
npm run lint:fix
```

### Type Check

```bash
npm run typecheck
```

### Format

```bash
npm run format
npm run format:check
```

## Usage

### Authentication

All API requests require a Bearer token in the Authorization header:

```bash
curl -X POST https://your-api-gateway-url/v1/payments \
  -H "Authorization: Bearer your_api_key" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 14500,
    "reference": "ORDER-123",
    "description": "Payment for order",
    "return_url": "https://your-service.gov.uk/payment-complete"
  }'
```

### Example: Create a Payment

```bash
curl -X POST https://your-api-gateway-url/v1/payments \
  -H "Authorization: Bearer test_api_key" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 14500,
    "reference": "ORDER-123",
    "description": "Pay your council tax",
    "return_url": "https://example.com/payment-complete",
    "email": "user@example.com",
    "language": "en",
    "metadata": {
      "order_id": "12345"
    }
  }'
```

### Example: Simulate Payment Completion (Test Only)

```bash
curl -X POST https://your-api-gateway-url/v1/mock/payments/{paymentId}/complete \
  -H "Authorization: Bearer test_api_key" \
  -H "Content-Type: application/json" \
  -d '{"success": true}'
```

### Example: Create a Refund

```bash
curl -X POST https://your-api-gateway-url/v1/payments/{paymentId}/refunds \
  -H "Authorization: Bearer test_api_key" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 5000
  }'
```

## AWS Lambda Deployment

### Build for Lambda

```bash
npm run build
```

### Create deployment package

```bash
zip -r function.zip dist/ node_modules/ package.json
```

### Lambda Configuration

- Runtime: Node.js 20.x
- Handler: `dist/index.handler`
- Memory: 256 MB (recommended)
- Timeout: 30 seconds

### Required IAM Permissions

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "secretsmanager:GetSecretValue"
      ],
      "Resource": "arn:aws:secretsmanager:*:*:secret:govuk-pay-mock/*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:ListBucket"
      ],
      "Resource": [
        "arn:aws:s3:::govuk-pay-mock-schemas",
        "arn:aws:s3:::govuk-pay-mock-schemas/*"
      ]
    }
  ]
}
```

## Project Structure

```
govuk-pay-mock/
├── src/
│   ├── config/          # Environment configuration
│   ├── handlers/        # API endpoint handlers
│   ├── middleware/      # Authentication middleware
│   ├── services/        # AWS services (Secrets Manager, S3)
│   ├── store/           # In-memory data store
│   ├── types/           # TypeScript type definitions
│   ├── utils/           # Utility functions
│   ├── index.ts         # Lambda handler entry point
│   └── local-server.ts  # Local Express dev server
├── scripts/
│   └── test-api.ts      # API integration test script
├── tests/
│   ├── unit/            # Unit tests
│   └── setup.ts         # Test configuration
├── schemas/             # JSON Schema templates for S3
├── .github/
│   └── workflows/
│       └── ci.yaml      # GitHub Actions workflow
├── .env                 # Local environment config (git ignored)
├── .env.example         # Example environment config
├── package.json
├── tsconfig.json
├── jest.config.js
├── eslint.config.mjs
└── README.md
```

## Testing Card Numbers

For MOTO payments, use these test card numbers:

| Card Number | Result |
|-------------|--------|
| 4242424242424242 | Success |
| 4000000000000002 | Declined |
| 4000000000000119 | Insufficient funds |
| 4000000000000127 | Invalid CVV |
| 4000000000000069 | Expired card |

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests and linting
5. Submit a pull request

## License

MIT

## References

- [GOV.UK Pay API Documentation](https://docs.payments.service.gov.uk/api_reference/)
- [GOV.UK Pay Integration Guide](https://docs.payments.service.gov.uk/integrate_with_govuk_pay/)
- [GOV.UK Pay OpenAPI Spec](https://github.com/alphagov/pay-publicapi/blob/master/openapi/publicapi_spec.json)
