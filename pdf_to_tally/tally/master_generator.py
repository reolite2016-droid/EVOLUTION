import xml.etree.ElementTree as ET
import os

class MasterGenerator:
    def __init__(self, data, config):
        self.data = data
        self.config = config
        self.root = ET.Element("ENVELOPE")
        self.header = ET.SubElement(self.root, "HEADER")
        ET.SubElement(self.header, "TALLYREQUEST").text = "Import Data"
        self.body = ET.SubElement(self.root, "BODY")
        self.import_data = ET.SubElement(self.body, "IMPORTDATA")
        self.request_desc = ET.SubElement(self.import_data, "REQUESTDESC")
        ET.SubElement(self.request_desc, "REPORTNAME").text = "All Masters"
        self.request_data = ET.SubElement(self.import_data, "REQUESTDATA")

    def generate_masters(self):
        # Ledgers
        # Supplier Ledger
        supplier_name = self.data["supplier_name"]
        if supplier_name not in self.config["existing_masters"]["ledgers"]:
            self.add_ledger(supplier_name, "Sundry Creditors")
        
        # GST Ledgers
        for ledger in self.config["ledgers"].values():
            if ledger not in self.config["existing_masters"]["ledgers"]:
                self.add_ledger(ledger, "Duties & Taxes")

        # Units
        for item in self.data["items"]:
            uom = item.get("uom", "PCS")
            if uom not in self.config["units"]:
                self.add_unit(uom)

        # Items
        for item in self.data["items"]:
            item_name_with_hsn = f"{item['name']} - {item['hsn']}"
            if item_name_with_hsn not in self.config["existing_masters"]["items"]:
                self.add_item(item_name_with_hsn, item.get("uom", "PCS"), item["hsn"])

    def add_ledger(self, name, group):
        tally_msg = ET.SubElement(self.request_data, "TALLYMESSAGE", {"xmlns:UDF": "TallyUDF"})
        ledger = ET.SubElement(tally_msg, "LEDGER", {"NAME": name, "ACTION": "Create"})
        ET.SubElement(ledger, "NAME").text = name
        ET.SubElement(ledger, "PARENT").text = group
        ET.SubElement(ledger, "ISBILLWISEON").text = "Yes"

    def add_unit(self, name):
        tally_msg = ET.SubElement(self.request_data, "TALLYMESSAGE", {"xmlns:UDF": "TallyUDF"})
        unit = ET.SubElement(tally_msg, "UNIT", {"NAME": name, "ACTION": "Create"})
        ET.SubElement(unit, "NAME").text = name
        ET.SubElement(unit, "ISSIMPLEUNIT").text = "Yes"

    def add_item(self, name, unit, hsn):
        tally_msg = ET.SubElement(self.request_data, "TALLYMESSAGE", {"xmlns:UDF": "TallyUDF"})
        item = ET.SubElement(tally_msg, "STOCKITEM", {"NAME": name, "ACTION": "Create"})
        ET.SubElement(item, "NAME").text = name
        ET.SubElement(item, "BASEUNITS").text = unit
        # HSN Rule: HSN must be attached inside stock item
        gst_details = ET.SubElement(item, "GSTDETAILS.LIST")
        ET.SubElement(gst_details, "HSNCODE").text = hsn
        ET.SubElement(gst_details, "TAXABILITY").text = "Taxable"

    def save(self, output_path):
        tree = ET.ElementTree(self.root)
        tree.write(output_path, encoding="UTF-8", xml_declaration=True)
