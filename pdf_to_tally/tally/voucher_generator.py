import xml.etree.ElementTree as ET
import os
from datetime import datetime

class VoucherGenerator:
    def __init__(self, data, config):
        self.data = data
        self.config = config
        self.root = ET.Element("ENVELOPE")
        self.header = ET.SubElement(self.root, "HEADER")
        ET.SubElement(self.header, "TALLYREQUEST").text = "Import Data"
        self.body = ET.SubElement(self.root, "BODY")
        self.import_data = ET.SubElement(self.body, "IMPORTDATA")
        self.request_desc = ET.SubElement(self.import_data, "REQUESTDESC")
        ET.SubElement(self.request_desc, "REPORTNAME").text = "Vouchers"
        self.request_data = ET.SubElement(self.import_data, "REQUESTDATA")

    def generate_voucher(self):
        # Voucher Number Rule: SupplierCode + Date + RunningNumber
        supplier_code = self.data["supplier_code"]
        inv_date = self.data["invoice_date"].replace('-', '').replace('/', '')
        running_no = self.config["voucher_running_number"]
        voucher_no = f"{supplier_code}{inv_date}{running_no}"

        tally_msg = ET.SubElement(self.request_data, "TALLYMESSAGE", {"xmlns:UDF": "TallyUDF"})
        voucher = ET.SubElement(tally_msg, "VOUCHER", {"VCHTYPE": "Purchase", "ACTION": "Create"})
        
        # Voucher Header
        ET.SubElement(voucher, "DATE").text = self.data["invoice_date"]
        ET.SubElement(voucher, "VOUCHERTYPENAME").text = "Purchase"
        ET.SubElement(voucher, "VOUCHERNUMBER").text = voucher_no
        ET.SubElement(voucher, "REFERENCE").text = self.data["invoice_no"]
        ET.SubElement(voucher, "PARTYLEDGERNAME").text = self.data["supplier_name"]
        ET.SubElement(voucher, "PERSISTEDVIEW").text = "Invoice Voucher View"

        # Party Ledger Entry (Credit)
        party_ledger = ET.SubElement(voucher, "LEDGERENTRIES.LIST")
        ET.SubElement(party_ledger, "LEDGERNAME").text = self.data["supplier_name"]
        ET.SubElement(party_ledger, "ISDEEMEDPOSITIVE").text = "No"
        ET.SubElement(party_ledger, "AMOUNT").text = str(self.data["total_amount"])

        # Inventory Entries (Debit)
        for item in self.data["items"]:
            inv_entry = ET.SubElement(voucher, "ALLINVENTORYENTRIES.LIST")
            item_name_with_hsn = f"{item['name']} - {item['hsn']}"
            ET.SubElement(inv_entry, "STOCKITEMNAME").text = item_name_with_hsn
            ET.SubElement(inv_entry, "ISDEEMEDPOSITIVE").text = "Yes"
            ET.SubElement(inv_entry, "RATE").text = str(item["rate"])
            ET.SubElement(inv_entry, "ACTUALQTY").text = f"{item['qty']} {item['uom']}"
            ET.SubElement(inv_entry, "BILLEDQTY").text = f"{item['qty']} {item['uom']}"
            ET.SubElement(inv_entry, "AMOUNT").text = f"-{item['amount']}"

            # Accounting Allocation for Item
            acc_alloc = ET.SubElement(inv_entry, "ACCOUNTINGALLOCATIONS.LIST")
            ET.SubElement(acc_alloc, "LEDGERNAME").text = self.config["ledgers"]["Purchase"]
            ET.SubElement(acc_alloc, "ISDEEMEDPOSITIVE").text = "Yes"
            ET.SubElement(acc_alloc, "AMOUNT").text = f"-{item['amount']}"

        # GST Ledger Entries (Debit)
        if self.data["cgst"] > 0:
            cgst_entry = ET.SubElement(voucher, "LEDGERENTRIES.LIST")
            ET.SubElement(cgst_entry, "LEDGERNAME").text = self.config["ledgers"]["CGST"]
            ET.SubElement(cgst_entry, "ISDEEMEDPOSITIVE").text = "Yes"
            ET.SubElement(cgst_entry, "AMOUNT").text = f"-{self.data['cgst']}"

        if self.data["sgst"] > 0:
            sgst_entry = ET.SubElement(voucher, "LEDGERENTRIES.LIST")
            ET.SubElement(sgst_entry, "LEDGERNAME").text = self.config["ledgers"]["SGST"]
            ET.SubElement(sgst_entry, "ISDEEMEDPOSITIVE").text = "Yes"
            ET.SubElement(sgst_entry, "AMOUNT").text = f"-{self.data['sgst']}"

        if self.data["igst"] > 0:
            igst_entry = ET.SubElement(voucher, "LEDGERENTRIES.LIST")
            ET.SubElement(igst_entry, "LEDGERNAME").text = self.config["ledgers"]["IGST"]
            ET.SubElement(igst_entry, "ISDEEMEDPOSITIVE").text = "Yes"
            ET.SubElement(igst_entry, "AMOUNT").text = f"-{self.data['igst']}"

    def save(self, output_path):
        tree = ET.ElementTree(self.root)
        tree.write(output_path, encoding="UTF-8", xml_declaration=True)
