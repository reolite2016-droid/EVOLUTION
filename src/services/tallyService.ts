import { PDFParse } from 'pdf-parse';
import { create } from 'xmlbuilder2';
import fs from 'fs';
import path from 'path';

interface Item {
  name: string;
  hsn: string;
  qty: number;
  uom: string;
  rate: number;
  amount: number;
}

interface InvoiceData {
  invoice_no: string;
  invoice_date: string;
  supplier_name: string;
  supplier_gstin: string;
  supplier_code: string;
  items: Item[];
  cgst: number;
  sgst: number;
  igst: number;
  total_amount: number;
}

export class TallyService {
  private configPath = path.join(process.cwd(), 'pdf_to_tally', 'config.json');
  private duplicatesPath = path.join(process.cwd(), 'pdf_to_tally', 'duplicates.json');

  private getConfig() {
    if (!fs.existsSync(this.configPath)) {
      return {
        suppliers: {},
        ledgers: {
          CGST: "Input CGST",
          SGST: "Input SGST",
          IGST: "Input IGST",
          Purchase: "Purchase Account"
        },
        units: ["PCS", "NOS", "KGS", "MTR"],
        existing_masters: {
          items: [],
          ledgers: ["Input CGST", "Input SGST", "Input IGST", "Purchase Account"]
        },
        voucher_running_number: 1001
      };
    }
    return JSON.parse(fs.readFileSync(this.configPath, 'utf-8'));
  }

  private saveConfig(config: any) {
    fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2));
  }

  private getDuplicates() {
    if (!fs.existsSync(this.duplicatesPath)) {
      return [];
    }
    return JSON.parse(fs.readFileSync(this.duplicatesPath, 'utf-8'));
  }

  private saveDuplicates(duplicates: string[]) {
    fs.writeFileSync(this.duplicatesPath, JSON.stringify(duplicates, null, 2));
  }

  async parsePDF(buffer: Buffer): Promise<InvoiceData> {
    const parser = new PDFParse({ data: buffer });
    const result = await parser.getText();
    const text = result.text;
    await parser.destroy();

    const invoiceData: InvoiceData = {
      invoice_no: "",
      invoice_date: "",
      supplier_name: "",
      supplier_gstin: "",
      supplier_code: "",
      items: [],
      cgst: 0,
      sgst: 0,
      igst: 0,
      total_amount: 0
    };

    // Regex extraction
    const invNoMatch = text.match(/Invoice\s*No\.?[:\s]*([A-Z0-9/-]+)/i);
    if (invNoMatch) invoiceData.invoice_no = invNoMatch[1].trim();

    const invDateMatch = text.match(/Date[:\s]*(\d{2}[-/]\d{2}[-/]\d{4})/i);
    if (invDateMatch) invoiceData.invoice_date = invDateMatch[1].trim();

    const gstinMatch = text.match(/GSTIN[:\s]*([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1})/i);
    if (gstinMatch) invoiceData.supplier_gstin = gstinMatch[1].trim();

    // Improved item extraction (line-based fallback for live app)
    const lines = text.split('\n');
    let lastItem: Item | null = null;
    for (const line of lines) {
      if (!line.trim()) continue;
      
      const hsnMatch = line.match(/(\d{4,8})/);
      const amountMatch = line.match(/([\d,]+\.\d{2})/g);
      
      if (hsnMatch && amountMatch && amountMatch.length >= 2) {
        // Likely an item row
        const name = line.split(hsnMatch[0])[0].trim() || "Unknown Item";
        const item: Item = {
          name: name,
          hsn: hsnMatch[0],
          qty: 1, // Default
          uom: "PCS",
          rate: parseFloat(amountMatch[0].replace(',', '')),
          amount: parseFloat(amountMatch[amountMatch.length - 1].replace(',', ''))
        };
        invoiceData.items.push(item);
        lastItem = item;
      } else if (lastItem && line.trim().length > 5 && !hsnMatch && !amountMatch) {
        // Multi-line name support (if it looks like a description)
        if (!line.toLowerCase().includes('total') && !line.toLowerCase().includes('gst')) {
          lastItem.name += " " + line.trim();
        }
      }
    }

    const cgstMatch = text.match(/CGST[:\s]*([\d,]+\.\d{2})/i);
    if (cgstMatch) invoiceData.cgst = parseFloat(cgstMatch[1].replace(',', ''));

    const sgstMatch = text.match(/SGST[:\s]*([\d,]+\.\d{2})/i);
    if (sgstMatch) invoiceData.sgst = parseFloat(sgstMatch[1].replace(',', ''));

    const igstMatch = text.match(/IGST[:\s]*([\d,]+\.\d{2})/i);
    if (igstMatch) invoiceData.igst = parseFloat(igstMatch[1].replace(',', ''));

    const totalMatch = text.match(/Total[:\s]*([\d,]+\.\d{2})/i);
    if (totalMatch) invoiceData.total_amount = parseFloat(totalMatch[1].replace(',', ''));

    return invoiceData;
  }

  async processInvoice(buffer: Buffer) {
    const data = await this.parsePDF(buffer);
    const config = this.getConfig();
    const duplicates = this.getDuplicates();

    // Validation
    if (!data.invoice_no || !data.invoice_date || !data.supplier_gstin) {
      throw new Error("Missing critical invoice fields");
    }

    for (const item of data.items) {
      if (!item.hsn) throw new Error(`Missing HSN for item: ${item.name}`);
    }

    // Duplicate check
    const duplicateKey = `${data.supplier_gstin}_${data.invoice_no}_${data.invoice_date}`;
    if (duplicates.includes(duplicateKey)) {
      throw new Error("Duplicate invoice detected");
    }

    // Find Supplier
    let supplierCode = "UNKNOWN";
    for (const [code, info] of Object.entries(config.suppliers as any)) {
      if ((info as any).gstin === data.supplier_gstin) {
        supplierCode = code;
        data.supplier_name = (info as any).name;
        break;
      }
    }

    if (supplierCode === "UNKNOWN") {
      supplierCode = `SUP${Object.keys(config.suppliers).length + 1}`.padStart(6, '0');
      config.suppliers[supplierCode] = {
        name: data.supplier_name || "New Supplier",
        gstin: data.supplier_gstin,
        ledger: data.supplier_name || "New Supplier",
        group: "Sundry Creditors"
      };
      data.supplier_name = config.suppliers[supplierCode].name;
    }
    data.supplier_code = supplierCode;

    // Generate XMLs
    const mastersXml = this.generateMastersXml(data, config);
    const voucherXml = this.generateVoucherXml(data, config);

    // Update config
    config.voucher_running_number += 1;
    this.saveConfig(config);

    // Log duplicate
    duplicates.push(duplicateKey);
    this.saveDuplicates(duplicates);

    return {
      status: "success",
      masters_xml: mastersXml,
      voucher_xml: voucherXml,
      voucher_no: `${data.supplier_code}${data.invoice_date.replace(/[-/]/g, '')}${config.voucher_running_number - 1}`
    };
  }

  private generateMastersXml(data: InvoiceData, config: any) {
    const root = create({ version: '1.0', encoding: 'UTF-8' })
      .ele('ENVELOPE')
        .ele('HEADER')
          .ele('TALLYREQUEST').txt('Import Data').up()
        .up()
        .ele('BODY')
          .ele('IMPORTDATA')
            .ele('REQUESTDESC')
              .ele('REPORTNAME').txt('All Masters').up()
            .up()
            .ele('REQUESTDATA');

    // Add Ledger
    if (!config.existing_masters.ledgers.includes(data.supplier_name)) {
      root.ele('TALLYMESSAGE', { 'xmlns:UDF': 'TallyUDF' })
        .ele('LEDGER', { NAME: data.supplier_name, ACTION: 'Create' })
          .ele('NAME').txt(data.supplier_name).up()
          .ele('PARENT').txt('Sundry Creditors').up()
          .ele('ISBILLWISEON').txt('Yes').up()
        .up()
      .up();
    }

    // Add Items
    for (const item of data.items) {
      const itemName = `${item.name} - ${item.hsn}`;
      if (!config.existing_masters.items.includes(itemName)) {
        root.ele('TALLYMESSAGE', { 'xmlns:UDF': 'TallyUDF' })
          .ele('STOCKITEM', { NAME: itemName, ACTION: 'Create' })
            .ele('NAME').txt(itemName).up()
            .ele('BASEUNITS').txt(item.uom).up()
            .ele('GSTDETAILS.LIST')
              .ele('HSNCODE').txt(item.hsn).up()
              .ele('TAXABILITY').txt('Taxable').up()
            .up()
          .up()
        .up();
      }
    }

    return root.end({ prettyPrint: true });
  }

  private generateVoucherXml(data: InvoiceData, config: any) {
    const invDate = data.invoice_date.replace(/[-/]/g, '');
    const voucherNo = `${data.supplier_code}${invDate}${config.voucher_running_number}`;

    const root = create({ version: '1.0', encoding: 'UTF-8' })
      .ele('ENVELOPE')
        .ele('HEADER')
          .ele('TALLYREQUEST').txt('Import Data').up()
        .up()
        .ele('BODY')
          .ele('IMPORTDATA')
            .ele('REQUESTDESC')
              .ele('REPORTNAME').txt('Vouchers').up()
            .up()
            .ele('REQUESTDATA');

    const voucher = root.ele('TALLYMESSAGE', { 'xmlns:UDF': 'TallyUDF' })
      .ele('VOUCHER', { VCHTYPE: 'Purchase', ACTION: 'Create' });

    voucher.ele('DATE').txt(data.invoice_date).up()
      .ele('VOUCHERTYPENAME').txt('Purchase').up()
      .ele('VOUCHERNUMBER').txt(voucherNo).up()
      .ele('REFERENCE').txt(data.invoice_no).up()
      .ele('PARTYLEDGERNAME').txt(data.supplier_name).up()
      .ele('PERSISTEDVIEW').txt('Invoice Voucher View').up();

    // Party Ledger Entry
    voucher.ele('LEDGERENTRIES.LIST')
      .ele('LEDGERNAME').txt(data.supplier_name).up()
      .ele('ISDEEMEDPOSITIVE').txt('No').up()
      .ele('AMOUNT').txt(data.total_amount.toString()).up()
    .up();

    // Inventory Entries
    for (const item of data.items) {
      const itemName = `${item.name} - ${item.hsn}`;
      const invEntry = voucher.ele('ALLINVENTORYENTRIES.LIST');
      invEntry.ele('STOCKITEMNAME').txt(itemName).up()
        .ele('ISDEEMEDPOSITIVE').txt('Yes').up()
        .ele('RATE').txt(item.rate.toString()).up()
        .ele('ACTUALQTY').txt(`${item.qty} ${item.uom}`).up()
        .ele('BILLEDQTY').txt(`${item.qty} ${item.uom}`).up()
        .ele('AMOUNT').txt(`-${item.amount}`).up();

      invEntry.ele('ACCOUNTINGALLOCATIONS.LIST')
        .ele('LEDGERNAME').txt(config.ledgers.Purchase).up()
        .ele('ISDEEMEDPOSITIVE').txt('Yes').up()
        .ele('AMOUNT').txt(`-${item.amount}`).up()
      .up();
      invEntry.up();
    }

    // GST Entries
    if (data.cgst > 0) {
      voucher.ele('LEDGERENTRIES.LIST')
        .ele('LEDGERNAME').txt(config.ledgers.CGST).up()
        .ele('ISDEEMEDPOSITIVE').txt('Yes').up()
        .ele('AMOUNT').txt(`-${data.cgst}`).up()
      .up();
    }
    if (data.sgst > 0) {
      voucher.ele('LEDGERENTRIES.LIST')
        .ele('LEDGERNAME').txt(config.ledgers.SGST).up()
        .ele('ISDEEMEDPOSITIVE').txt('Yes').up()
        .ele('AMOUNT').txt(`-${data.sgst}`).up()
      .up();
    }
    if (data.igst > 0) {
      voucher.ele('LEDGERENTRIES.LIST')
        .ele('LEDGERNAME').txt(config.ledgers.IGST).up()
        .ele('ISDEEMEDPOSITIVE').txt('Yes').up()
        .ele('AMOUNT').txt(`-${data.igst}`).up()
      .up();
    }

    return root.end({ prettyPrint: true });
  }
}
