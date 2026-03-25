import { describe, it, expect } from "vitest";
import { validatePdfMagicBytes } from "../file-validation";

describe("validatePdfMagicBytes", () => {
  it("accepts a valid PDF buffer", () => {
    const pdfHeader = Buffer.from("%PDF-1.4 ...", "ascii");
    expect(validatePdfMagicBytes(pdfHeader)).toBe(true);
  });

  it("rejects a buffer that does not start with %PDF-", () => {
    const notPdf = Buffer.from("This is not a PDF", "ascii");
    expect(validatePdfMagicBytes(notPdf)).toBe(false);
  });

  it("rejects an empty buffer", () => {
    expect(validatePdfMagicBytes(Buffer.alloc(0))).toBe(false);
  });

  it("rejects a buffer shorter than 5 bytes", () => {
    expect(validatePdfMagicBytes(Buffer.from("%PDF", "ascii"))).toBe(false);
  });

  it("accepts PDF with version variants", () => {
    expect(validatePdfMagicBytes(Buffer.from("%PDF-2.0 content", "ascii"))).toBe(true);
  });
});
