import sys
import json
import os
from parser.pdf_parser import PDFParser
from tally.master_generator import MasterGenerator
from tally.voucher_generator import VoucherGenerator

def main(pdf_path):
    # Load Config
    config_path = os.path.join(os.path.dirname(__file__), "config.json")
    with open(config_path, "r") as f:
        config = json.load(f)

    # Parse PDF
    parser = PDFParser(pdf_path)
    try:
        data = parser.parse()
        parser.validate()
    except Exception as e:
        print(json.dumps({"error": str(e)}))
        return

    # Duplicate Check: Supplier GSTIN + Invoice Number + Invoice Date
    # In a real app, we would check a database. Here we'll just check a local log.
    duplicate_log_path = os.path.join(os.path.dirname(__file__), "duplicates.json")
    if os.path.exists(duplicate_log_path):
        with open(duplicate_log_path, "r") as f:
            duplicates = json.load(f)
    else:
        duplicates = []

    duplicate_key = f"{data['supplier_gstin']}_{data['invoice_no']}_{data['invoice_date']}"
    if duplicate_key in duplicates:
        print(json.dumps({"error": "Duplicate invoice detected"}))
        return

    # Find Supplier Code
    supplier_code = "UNKNOWN"
    for code, info in config["suppliers"].items():
        if info["gstin"] == data["supplier_gstin"]:
            supplier_code = code
            data["supplier_name"] = info["name"]
            break
    
    if supplier_code == "UNKNOWN":
        # For demo purposes, we'll create a new supplier code
        supplier_code = f"SUP{len(config['suppliers']) + 1:03d}"
        config["suppliers"][supplier_code] = {
            "name": data.get("supplier_name", "New Supplier"),
            "gstin": data["supplier_gstin"],
            "ledger": data.get("supplier_name", "New Supplier"),
            "group": "Sundry Creditors"
        }
        data["supplier_name"] = config["suppliers"][supplier_code]["name"]

    data["supplier_code"] = supplier_code

    # Generate Masters XML (if required)
    masters_path = os.path.join(os.path.dirname(__file__), "output", "masters.xml")
    master_gen = MasterGenerator(data, config)
    master_gen.generate_masters()
    master_gen.save(masters_path)

    # Generate Voucher XML
    voucher_path = os.path.join(os.path.dirname(__file__), "output", "voucher.xml")
    voucher_gen = VoucherGenerator(data, config)
    voucher_gen.generate_voucher()
    voucher_gen.save(voucher_path)

    # Update Config (Running Number)
    config["voucher_running_number"] += 1
    with open(config_path, "w") as f:
        json.dump(config, f, indent=2)

    # Log Duplicate
    duplicates.append(duplicate_key)
    with open(duplicate_log_path, "w") as f:
        json.dump(duplicates, f, indent=2)

    print(json.dumps({
        "status": "success",
        "masters_xml": masters_path,
        "voucher_xml": voucher_path,
        "voucher_no": f"{data['supplier_code']}{data['invoice_date'].replace('-', '').replace('/', '')}{config['voucher_running_number'] - 1}"
    }))

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No PDF path provided"}))
    else:
        main(sys.argv[1])
