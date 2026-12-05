import type { AuthHeader, Preset } from "./presets";

/**
 * The tools a company can add with a read key. Every entry was written from the tool's public API reference in November 2026.
 * `proof` says how far each one has been proven: "wire" entries refused a made-up key on 12 November 2026, at the address and
 * in the key format written here. Leave it out for a new entry until a real request has been made.
 * `spec` is the tool's own published API description (OpenAPI) that the entry was compared with on 12 November 2026: every path
 * listed here exists there as a GET, the description declares this way of sending the key, and the record sits where `at` and
 * `lift` say. Entries without it either have no published description or did not match it in full.
 * Keep entries small: a host, how the key is sent, and the single records a check may read.
 */
const bearer: AuthHeader[] = [{ name: "authorization", value: "Bearer {token}" }];
const basic = (value: string): AuthHeader[] => [{ name: "authorization", value, basic: true }];
const header = (name: string, value = "{token}"): AuthHeader[] => [{ name, value }];
const subdomain = (label: string, hint: string) => ({ label, hint });
const JSON_API = { accept: "application/vnd.api+json" };

export const PRESETS: Preset[] = [
  // Payments and billing
  { id: "mollie", proof: "wire", name: "Mollie", group: "Payments and billing", host: "api.mollie.com", prefix: "/v2", credential: "API key, or an access token limited to reading payments", auth: bearer,
    objects: [{ path: "/payments/{id}" }, { path: "/customers/{customer_id}/subscriptions/{id}" }], docs: "https://docs.mollie.com/reference/get-payment", spec: "https://raw.githubusercontent.com/mollie/openapi/main/specs.yaml" },
  { id: "gocardless", proof: "wire", name: "GoCardless", group: "Payments and billing", host: "api.gocardless.com", credential: "Read-only access token", auth: bearer, headers: { "gocardless-version": "2015-07-06" },
    objects: [{ path: "/payments/{id}", at: "payments" }, { path: "/mandates/{id}", at: "mandates" }, { path: "/subscriptions/{id}", at: "subscriptions" }, { path: "/customers/{id}", at: "customers", missing: [410] }], docs: "https://docs.gocardless.com/api-reference" },
  { id: "paddle", proof: "wire", name: "Paddle", group: "Payments and billing", host: "api.paddle.com", credential: "API key with read permissions only", auth: bearer, headers: { "paddle-version": "1" },
    objects: [{ path: "/subscriptions/{id}", at: "data" }, { path: "/transactions/{id}", at: "data" }, { path: "/customers/{id}", at: "data" }], docs: "https://developer.paddle.com/api-reference/subscriptions/get-subscription", spec: "https://raw.githubusercontent.com/PaddleHQ/paddle-openapi/main/v1/openapi.yaml" },
  { id: "chargebee", name: "Chargebee", group: "Payments and billing", host: "{account}.chargebee.com", prefix: "/api/v2", account: subdomain("Site name", "acme"), credential: "Read-only API key", auth: basic("{token}:"),
    objects: [{ path: "/subscriptions/{id}", at: "subscription" }, { path: "/customers/{id}", at: "customer" }, { path: "/invoices/{id}", at: "invoice" }], seconds: /(_at|_end|_start|_till)$|^(date|due_date|start_date|pause_date|resume_date|expected_payment_date|txn_date|cn_date|date_from|date_to|due_since|vat_number_validated_time)$/, docs: "https://apidocs.chargebee.com/docs/api/subscriptions", spec: "https://raw.githubusercontent.com/chargebee/openapi/main/spec/chargebee_api_v2_pc_v2_spec.json" },
  { id: "lemonsqueezy", proof: "wire", name: "Lemon Squeezy", group: "Payments and billing", host: "api.lemonsqueezy.com", prefix: "/v1", credential: "API key", auth: bearer, headers: JSON_API,
    objects: [{ path: "/orders/{id}", at: "data", lift: "attributes" }, { path: "/subscriptions/{id}", at: "data", lift: "attributes" }, { path: "/customers/{id}", at: "data", lift: "attributes" }], docs: "https://docs.lemonsqueezy.com/api/orders/retrieve-order" },
  { id: "square", proof: "wire", name: "Square", group: "Payments and billing", host: "connect.squareup.com", prefix: "/v2", credential: "Access token", auth: bearer, headers: { "square-version": "2026-09-16" },
    objects: [{ path: "/payments/{payment_id}", at: "payment" }, { path: "/customers/{customer_id}", at: "customer" }], docs: "https://developer.squareup.com/reference/square/payments-api/get-payment", spec: "https://raw.githubusercontent.com/square/connect-api-specification/master/api.json" },
  { id: "paypal", proof: "wire", name: "PayPal", group: "Payments and billing", host: "api-m.paypal.com", user: { label: "Client ID", hint: "From Apps & Credentials" }, credential: "Client secret", auth: bearer, exchange: { path: "/v1/oauth2/token", send: "basic" },
    objects: [{ path: "/v2/checkout/orders/{id}" }, { path: "/v2/payments/captures/{capture_id}" }], docs: "https://developer.paypal.com/api/orders/v2/orders-get", spec: "https://github.com/paypal/paypal-rest-api-specifications/tree/main/openapi" },

  // Shops and shipping
  { id: "shopify", name: "Shopify", group: "Shops and shipping", host: "{account}.myshopify.com", prefix: "/admin/api/2026-10", account: subdomain("Shop name", "your-shop (before .myshopify.com)"), credential: "Admin API access token with read_orders", auth: header("x-shopify-access-token"),
    objects: [{ path: "/orders/{id}", at: "data.order", graphql: { path: "/graphql.json", idPrefix: "gid://shopify/Order/", query: "query($id: ID!) { order(id: $id) { id name createdAt cancelledAt closedAt displayFinancialStatus displayFulfillmentStatus totalPriceSet { shopMoney { amount currencyCode } } } }" } }], docs: "https://shopify.dev/docs/api/admin-graphql/latest/queries/order" },
  { id: "bigcommerce", name: "BigCommerce", group: "Shops and shipping", host: "api.bigcommerce.com", prefix: "/stores", credential: "Store-level API token with read-only order access", auth: header("x-auth-token"),
    objects: [{ path: "/{store_hash}/v2/orders/{id}" }], docs: "https://docs.bigcommerce.com/developer/api-reference/rest/admin/management/orders/get-order", spec: "https://docs.bigcommerce.com/openapi/admin-management-orders.json" },
  { id: "sendcloud", proof: "wire", name: "Sendcloud", group: "Shops and shipping", host: "panel.sendcloud.sc", prefix: "/api/v3", user: { label: "Public key", hint: "From your API integration" }, credential: "Secret key", auth: basic("{user}:{token}"),
    objects: [{ path: "/orders/{id}", at: "data" }, { path: "/shipments/{id}", at: "data" }], docs: "https://sendcloud.dev/api/v3/orders/retrieve-an-order", spec: "https://sendcloud.dev/.openapi/v3/orders/openapi.yaml" },
  { id: "easypost", proof: "wire", name: "EasyPost", group: "Shops and shipping", host: "api.easypost.com", prefix: "/v2", credential: "API key", auth: basic("{token}:"),
    objects: [{ path: "/shipments/{id}" }, { path: "/trackers/{id}" }], docs: "https://docs.easypost.com/docs/shipments" },
  { id: "shippo", proof: "wire", name: "Shippo", group: "Shops and shipping", host: "api.goshippo.com", credential: "Developer key", auth: header("authorization", "ShippoToken {token}"),
    objects: [{ path: "/orders/{id}" }, { path: "/shipments/{id}" }, { path: "/tracks/{carrier}/{tracking_number}" }], docs: "https://docs.goshippo.com/api-reference/orders/retrieve-an-order", spec: "https://docs.goshippo.com/spec/shippoapi/public-api.yaml" },
  { id: "shipstation", proof: "wire", name: "ShipStation", group: "Shops and shipping", host: "api.shipstation.com", prefix: "/v2", credential: "API key (v2)", auth: header("api-key"),
    objects: [{ path: "/shipments/{shipment_id}" }], docs: "https://docs.shipstation.com/apis/openapi/shipments/get_shipment_by_id", spec: "https://docs.shipstation.com/_bundle/apis/@shipstation-v2/openapi.yaml" },

  // Support
  { id: "zendesk", name: "Zendesk", group: "Support", host: "{account}.zendesk.com", prefix: "/api/v2", account: subdomain("Subdomain", "acme (before .zendesk.com)"), user: { label: "Agent email", hint: "agent@acme.com" }, credential: "API token", auth: basic("{user}/token:{token}"),
    objects: [{ path: "/tickets/{id}", at: "ticket" }, { path: "/users/{id}", at: "user" }], seconds: /^generated_timestamp$/, docs: "https://developer.zendesk.com/api-reference/ticketing/tickets/tickets/", spec: "https://developer.zendesk.com/zendesk/oas.yaml" },
  { id: "freshdesk", name: "Freshdesk", group: "Support", host: "{account}.freshdesk.com", prefix: "/api/v2", account: subdomain("Portal name", "acme (before .freshdesk.com)"), credential: "API key", auth: basic("{token}:X"),
    objects: [{ path: "/tickets/{id}" }], docs: "https://developers.freshdesk.com/api/" },
  { id: "intercom", proof: "wire", name: "Intercom", group: "Support", host: "api.intercom.io", credential: "Access token with read scopes", auth: bearer, headers: { "intercom-version": "2.18" },
    objects: [{ path: "/contacts/{id}", missing: [410] }, { path: "/conversations/{id}" }], seconds: /_at$|^waiting_since$/, docs: "https://developers.intercom.com/docs/references/rest-api/api.intercom.io/contacts/showcontact", spec: "https://raw.githubusercontent.com/intercom/Intercom-OpenAPI/main/descriptions/2.18/api.intercom.io.yaml" },
  { id: "front", proof: "wire", name: "Front", group: "Support", host: "api2.frontapp.com", credential: "API token, read only", auth: bearer,
    objects: [{ path: "/conversations/{id}" }, { path: "/contacts/{id}" }], seconds: /_at$|^waiting_since$/, docs: "https://dev.frontapp.com/reference/get-conversation-by-id", spec: "https://raw.githubusercontent.com/frontapp/front-api-specs/main/core-api/core-api.json" },
  { id: "gorgias", name: "Gorgias", group: "Support", host: "{account}.gorgias.com", prefix: "/api", account: subdomain("Account name", "acme (before .gorgias.com)"), user: { label: "Login email", hint: "agent@acme.com" }, credential: "API key", auth: basic("{user}:{token}"),
    objects: [{ path: "/tickets/{id}" }, { path: "/customers/{id}" }], docs: "https://developers.gorgias.com/reference/get-ticket", spec: "https://dash.readme.com/api/v1/api-registry/148u8299mvua3ofm" },
  { id: "kustomer", name: "Kustomer", group: "Support", host: "{account}.api.kustomerapp.com", account: subdomain("Organisation name", "acme (before .kustomerapp.com)"), credential: "API key with read roles", auth: bearer,
    objects: [{ path: "/v1/customers/{id}", at: "data", lift: "attributes" }, { path: "/v1/conversations/{id}", at: "data", lift: "attributes" }], docs: "https://developer.kustomer.com/api/core-resources/get-customer-by-id" },

  // Sales and marketing
  { id: "pipedrive", name: "Pipedrive", group: "Sales and marketing", host: "{account}.pipedrive.com", prefix: "/api/v2", account: subdomain("Company domain", "acme (before .pipedrive.com)"), credential: "API token", auth: header("x-api-token"),
    objects: [{ path: "/deals/{id}", at: "data" }, { path: "/persons/{id}", at: "data" }], docs: "https://pipedrive.readme.io/docs/core-api-concepts-authentication", spec: "https://developers.pipedrive.com/docs/api/v1/openapi-v2.yaml" },
  { id: "close", proof: "wire", name: "Close", group: "Sales and marketing", host: "api.close.com", prefix: "/api/v1", credential: "API key", auth: basic("{token}:"),
    objects: [{ path: "/lead/{id}/" }, { path: "/opportunity/{id}/" }, { path: "/contact/{id}/" }], docs: "https://developer.close.com/api/resources/leads/get", spec: "https://developer.close.com/openapi.json" },
  { id: "attio", proof: "wire", name: "Attio", group: "Sales and marketing", host: "api.attio.com", prefix: "/v2", credential: "Access token with record read scope", auth: bearer,
    objects: [{ path: "/objects/{object}/records/{record_id}", at: "data" }], docs: "https://docs.attio.com/rest-api/endpoint-reference/records/get-a-record", spec: "https://api.attio.com/openapi/api" },
  { id: "copper", proof: "wire", name: "Copper", group: "Sales and marketing", host: "api.copper.com", prefix: "/developer_api/v1", user: { label: "Email of the key's owner", hint: "owner@acme.com" }, credential: "API key", auth: [{ name: "x-pw-accesstoken", value: "{token}" }, { name: "x-pw-useremail", value: "{user}" }], headers: { "x-pw-application": "developer_api", "content-type": "application/json" },
    objects: [{ path: "/people/{id}" }, { path: "/companies/{id}" }, { path: "/opportunities/{id}" }], seconds: /^date_/, docs: "https://developer.copper.com/people/fetch-a-person-by-id.html" },
  { id: "freshsales", name: "Freshsales", group: "Sales and marketing", host: "{account}.myfreshworks.com", prefix: "/crm/sales/api", account: subdomain("Bundle alias", "acme (before .myfreshworks.com)"), credential: "API key", auth: header("authorization", "Token token={token}"),
    objects: [{ path: "/contacts/{id}", at: "contact" }, { path: "/deals/{id}", at: "deal" }], docs: "https://developers.freshworks.com/crm/api/" },
  { id: "klaviyo", proof: "wire", name: "Klaviyo", group: "Sales and marketing", host: "a.klaviyo.com", prefix: "/api", credential: "Private API key, read-only", auth: header("authorization", "Klaviyo-API-Key {token}"), headers: { ...JSON_API, revision: "2026-10-15" },
    objects: [{ path: "/profiles/{id}", at: "data", lift: "attributes" }], docs: "https://developers.klaviyo.com/en/reference/get_profile", spec: "https://raw.githubusercontent.com/klaviyo/openapi/main/openapi/stable.json" },
  { id: "brevo", proof: "wire", name: "Brevo", group: "Sales and marketing", host: "api.brevo.com", prefix: "/v3", credential: "API key", auth: header("api-key"),
    objects: [{ path: "/contacts/{identifier}" }], docs: "https://developers.brevo.com/reference/get-contact-info", spec: "https://api.brevo.com/v3/swagger_definition_v3.yml" },
  { id: "mailchimp", proof: "wire", name: "Mailchimp", group: "Sales and marketing", host: "{account}.api.mailchimp.com", prefix: "/3.0", account: subdomain("Data centre", "us21 (the end of your API key)"), credential: "API key", auth: basic("key:{token}"),
    objects: [{ path: "/lists/{list_id}/members/{subscriber_hash}" }], docs: "https://mailchimp.com/developer/marketing/api/list-members/get-member-info/", spec: "https://api.mailchimp.com/schema/3.0/Swagger.json?expand" },
  { id: "activecampaign", name: "ActiveCampaign", group: "Sales and marketing", host: "{account}.api-us1.com", prefix: "/api/3", account: subdomain("Account name", "acme (from the API URL in Settings, Developer)"), credential: "API key", auth: header("api-token"),
    objects: [{ path: "/contacts/{id}", at: "contact" }], docs: "https://developers.activecampaign.com/reference/get-contact", spec: "https://developers.activecampaign.com/openapi/v3.json" },
  { id: "customerio", proof: "wire", name: "Customer.io (US)", group: "Sales and marketing", host: "api.customer.io", credential: "App API key", auth: bearer,
    objects: [{ path: "/v1/customers/{customer_id}/attributes", at: "customer", lift: "attributes" }], docs: "https://docs.customer.io/integrations/api/app/tag/customers/getpersonattributes/", spec: "https://docs.customer.io/files/journeys-app.json" },
  { id: "customerio-eu", proof: "wire", name: "Customer.io (EU)", group: "Sales and marketing", host: "api-eu.customer.io", credential: "App API key", auth: bearer,
    objects: [{ path: "/v1/customers/{customer_id}/attributes", at: "customer", lift: "attributes" }], docs: "https://docs.customer.io/integrations/api/app/tag/customers/getpersonattributes/", spec: "https://docs.customer.io/files/journeys-app.json" },

  // People and payroll
  { id: "bamboohr", name: "BambooHR", group: "People and payroll", host: "{account}.bamboohr.com", prefix: "/api/v1", account: subdomain("Company subdomain", "acme (before .bamboohr.com)"), credential: "API key", auth: basic("{token}:x"),
    objects: [{ path: "/employees/{id}", fields: "fields" }], docs: "https://documentation.bamboohr.com/reference/get-employee" },
  { id: "factorial", proof: "wire", name: "Factorial", group: "People and payroll", host: "api.factorialhr.com", prefix: "/api/2026-10-01", credential: "API key", auth: header("x-api-key"),
    objects: [{ path: "/resources/employees/employees/{id}" }], docs: "https://apidoc.factorialhr.com/reference/get_api-2026-10-01-resources-employees-employees-id", spec: "https://api.factorialhr.com/oas/?version=2026-10-01" },
  { id: "deel", proof: "wire", name: "Deel", group: "People and payroll", host: "api.letsdeel.com", prefix: "/rest/v2", credential: "Access token with contracts:read", auth: bearer,
    objects: [{ path: "/contracts/{contract_id}", at: "data" }], docs: "https://developer.deel.com/api/endpoints/contracts/get-contract" },
  { id: "personio", proof: "wire", name: "Personio", group: "People and payroll", host: "api.personio.de", user: { label: "Client ID", hint: "From API credentials" }, credential: "Client secret", auth: bearer, exchange: { path: "/v2/auth/token", send: "form" },
    objects: [{ path: "/v2/persons/{id}" }, { path: "/v2/persons/{person_id}/employments/{id}" }], docs: "https://developer.personio.de/reference/get_v2-persons-id" },

  // Accounting and banking
  { id: "lexware", proof: "wire", name: "Lexware Office", group: "Accounting and banking", host: "api.lexware.io", prefix: "/v1", credential: "Public API key", auth: bearer,
    objects: [{ path: "/invoices/{id}" }, { path: "/contacts/{id}" }], docs: "https://developers.lexware.io/docs/" },
  { id: "sevdesk", proof: "wire", name: "sevDesk", group: "Accounting and banking", host: "my.sevdesk.de", prefix: "/api/v1", credential: "API token", auth: header("authorization"),
    objects: [{ path: "/Invoice/{id}", at: "objects.0", missing: [400] }, { path: "/Contact/{id}", at: "objects.0", missing: [400] }], docs: "https://api.sevdesk.de/", spec: "https://api.sevdesk.de/openapi.yaml" },
  { id: "moneybird", proof: "wire", name: "Moneybird", group: "Accounting and banking", host: "moneybird.com", prefix: "/api/v2", credential: "Personal API token", auth: bearer,
    objects: [{ path: "/{administration_id}/sales_invoices/{id}.json" }, { path: "/{administration_id}/contacts/{id}.json" }, { path: "/{administration_id}/financial_mutations/{id}.json" }], docs: "https://developer.moneybird.com/api/sales_invoices/", spec: "https://raw.githubusercontent.com/moneybird/openapi/refs/heads/main/openapi.yml" },
  { id: "pennylane", proof: "wire", name: "Pennylane", group: "Accounting and banking", host: "app.pennylane.com", prefix: "/api/external/v2", credential: "Company API token, read-only scopes", auth: bearer,
    objects: [{ path: "/customer_invoices/{id}" }], docs: "https://pennylane.readme.io/v2.0/reference/getcustomerinvoice", spec: "https://pennylane.readme.io/openapi/accounting.json" },
  { id: "holded", proof: "wire", name: "Holded", group: "Accounting and banking", host: "api.holded.com", prefix: "/api/v2", credential: "API key with read scopes", auth: bearer,
    objects: [{ path: "/invoices/{id}" }, { path: "/contacts/{id}" }], docs: "https://www.holded.com/developers/api-reference/invoices/get-an-invoice", spec: "https://api.holded.com/openapi/api2.json" },
  { id: "qonto", proof: "wire", name: "Qonto", group: "Accounting and banking", host: "thirdparty.qonto.com", prefix: "/v2", user: { label: "Login", hint: "Shown next to the API key" }, credential: "Secret key", auth: header("authorization", "{user}:{token}"),
    objects: [{ path: "/transactions/{id}", at: "transaction" }, { path: "/sepa/transfers/{id}", at: "transfer" }], docs: "https://docs.qonto.com/api-reference/business-api/transactions-statements/transactions/retrieve-a-transaction", spec: "https://docs.qonto.com/api-reference/business-api/transactions-statements/transactions/retrieve-a-transaction.md" },
  { id: "wise", proof: "wire", name: "Wise", group: "Accounting and banking", host: "api.wise.com", prefix: "/v1", credential: "Personal API token", auth: bearer,
    objects: [{ path: "/transfers/{id}" }], docs: "https://docs.wise.com/api-reference/transfer/transferget" },

  // Tables and work
  { id: "airtable", name: "Airtable", group: "Tables and work", host: "api.airtable.com", prefix: "/v0", credential: "Personal access token with data.records:read", auth: bearer,
    objects: [{ path: "/{base_id}/{table}/{record_id}", lift: "fields" }], docs: "https://airtable.com/developers/web/api/get-record", spec: "https://airtable.com/developers/web/api/get-record" },
  { id: "baserow", proof: "wire", name: "Baserow", group: "Tables and work", host: "api.baserow.io", prefix: "/api/database/rows/table", credential: "Database token with read permission", auth: header("authorization", "Token {token}"),
    objects: [{ path: "/{table_id}/{row_id}/", query: "user_field_names=true" }], docs: "https://baserow.io/user-docs/personal-api-tokens", spec: "https://api.baserow.io/api/schema.json" },
  { id: "nocodb", name: "NocoDB", group: "Tables and work", host: "app.nocodb.com", prefix: "/api/v3/data", credential: "API token", auth: header("xc-token"),
    objects: [{ path: "/{base_id}/{table_id}/records/{record_id}", lift: "fields" }], docs: "https://nocodb.com/docs/product-docs/developer-resources/rest-apis", spec: "https://raw.githubusercontent.com/nocodb/nocodb/develop/packages/nocodb/src/schema/swagger-v3.json" },
  { id: "coda", proof: "wire", name: "Coda", group: "Tables and work", host: "docs.superhuman.com", prefix: "/apis/v1", credential: "API token, read-only", auth: bearer,
    objects: [{ path: "/docs/{doc_id}/tables/{table}/rows/{row}", query: "useColumnNames=true", lift: "values" }], docs: "https://docs.superhuman.com/developers/apis/v1", spec: "https://coda.io/apis/v1/openapi.yaml" },
  { id: "asana", proof: "wire", name: "Asana", group: "Tables and work", host: "app.asana.com", prefix: "/api/1.0", credential: "Personal access token", auth: bearer,
    objects: [{ path: "/tasks/{task_gid}", at: "data", fields: "opt_fields", fieldPaths: true }], docs: "https://developers.asana.com/reference/gettask", spec: "https://raw.githubusercontent.com/Asana/openapi/master/defs/asana_oas.yaml" },
  { id: "clickup", proof: "wire", name: "ClickUp", group: "Tables and work", host: "api.clickup.com", prefix: "/api/v2", credential: "Personal API token", auth: header("authorization"),
    objects: [{ path: "/task/{task_id}" }], millis: /^date_|^due_date$|^start_date$/, docs: "https://developer.clickup.com/reference/gettask", spec: "https://developer.clickup.com/openapi/clickup-api-v2-reference.json" },
  { id: "jira", name: "Jira", group: "Tables and work", host: "{account}.atlassian.net", prefix: "/rest/api/3", account: subdomain("Site name", "acme (before .atlassian.net)"), user: { label: "Account email", hint: "you@acme.com" }, credential: "API token", auth: basic("{user}:{token}"),
    objects: [{ path: "/issue/{issue}", lift: "fields", fields: "fields" }], docs: "https://developer.atlassian.com/cloud/jira/platform/basic-auth-for-rest-apis/", spec: "https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json" },
  { id: "gitlab", proof: "wire", name: "GitLab", group: "Tables and work", host: "gitlab.com", prefix: "/api/v4", credential: "Access token with read_api", auth: header("private-token"),
    objects: [{ path: "/projects/{project_id}/issues/{issue_iid}" }], docs: "https://docs.gitlab.com/api/issues/", spec: "https://gitlab.com/gitlab-org/gitlab/-/raw/master/doc/api/openapi/openapi_v3.yaml" },
  { id: "calendly", proof: "wire", name: "Calendly", group: "Tables and work", host: "api.calendly.com", credential: "Personal access token", auth: bearer,
    objects: [{ path: "/scheduled_events/{uuid}", at: "resource" }, { path: "/scheduled_events/{event_uuid}/invitees/{invitee_uuid}", at: "resource" }], docs: "https://developer.calendly.com/docs/authentication/how-to-authenticate-with-personal-access-tokens" },
  { id: "calcom", proof: "wire", name: "Cal.com", group: "Tables and work", host: "api.cal.com", prefix: "/v2", credential: "API key", auth: bearer, headers: { "cal-api-version": "2026-02-25" },
    objects: [{ path: "/bookings/{booking_uid}", at: "data" }], docs: "https://cal.com/docs/api-reference/v2/bookings/get-a-booking", spec: "https://raw.githubusercontent.com/calcom/cal.com/main/docs/api-reference/v2/openapi.json" },
];
