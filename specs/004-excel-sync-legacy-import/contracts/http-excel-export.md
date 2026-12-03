# Contract: Excel Export API

**Base URL**: `https://<SITE_ADDRESS>` | **Auth**: session required | **Permission**: `excel.export`

## GET `/api/excel/export`

- Builds one workbook with the `Customers` and `Documents` sheets from
  [`workbook-format.md`](workbook-format.md).
- Document links are absolute and use the configured public base address.
- **200** returns the file with:

  | Header | Value |
  |---|---|
  | `Content-Type` | `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` |
  | `Content-Disposition` | `attachment; filename="customers-YYYY-MM-DD_HHMM.xlsx"` |

- **401** `not_authenticated`.
- **403** `forbidden` with `context.missing_permission = "excel.export"`.
- **500** with a clear `detail` if the workbook cannot be built; no partial file is returned.

## Notes

- The export always contains all customers and all documents; there is no filter in this phase.
- Rows are ordered naturally by house number; document rows by customer order then newest first.
- A customer with no documents appears on the customer sheet with `Document Count = 0` and no document
  rows.
- The response streams a complete in-memory workbook; the file is not retained on the server.
