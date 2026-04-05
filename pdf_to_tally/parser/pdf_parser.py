import re
import pdfplumber
import json
import os

class PDFParser:
    def __init__(self, pdf_path):
        self.pdf_path = pdf_path
        self.invoice_data = {
            "invoice_no": "",
            "invoice_date": "",
            "supplier_name": "",
            "supplier_gstin": "",
            "items": [],
            "cgst": 0.0,
            "sgst": 0.0,
            "igst": 0.0,
            "total_amount": 0.0
        }

    def _clean_text(self, text):
        if not text: return ""
        return text.strip().replace('\n', ' ')

    def _parse_float(self, text):
        if not text: return 0.0
        try:
            # Remove currency symbols and commas
            clean = re.sub(r'[^\d.]', '', str(text).replace(',', ''))
            return float(clean) if clean else 0.0
        except ValueError:
            return 0.0

    def _extract_regex(self, text, pattern):
        match = re.search(pattern, text, re.I)
        return match.group(1).strip() if match else ""

    def _map_columns(self, header):
        mapping = {}
        for i, col in enumerate(header):
            if not col: continue
            col_lower = str(col).lower()
            if any(k in col_lower for k in ["description", "item", "particulars", "name"]):
                mapping["name"] = i
            elif any(k in col_lower for k in ["hsn", "sac"]):
                mapping["hsn"] = i
            elif any(k in col_lower for k in ["qty", "quantity"]):
                mapping["qty"] = i
            elif any(k in col_lower for k in ["rate", "price", "unit cost"]):
                mapping["rate"] = i
            elif any(k in col_lower for k in ["amount", "total", "value"]):
                # Avoid mapping tax amounts to main amount if possible
                if not any(k in col_lower for k in ["tax", "gst"]):
                    mapping["amount"] = i
            elif any(k in col_lower for k in ["uom", "unit", "nos", "pcs"]):
                mapping["uom"] = i
        return mapping

    def _get_col(self, row, mapping, key):
        idx = mapping.get(key)
        if idx is not None and idx < len(row):
            return str(row[idx]).strip() if row[idx] else ""
        return ""

    def parse(self):
        with pdfplumber.open(self.pdf_path) as pdf:
            full_text = ""
            for page in pdf.pages:
                full_text += (page.extract_text() or "") + "\n"
            
            # Header Extraction
            self.invoice_data["invoice_no"] = self._extract_regex(full_text, r"Invoice\s*No\.?[:\s]*([A-Z0-9/-]+)")
            self.invoice_data["invoice_date"] = self._extract_regex(full_text, r"Date[:\s]*(\d{2}[-/]\d{2}[-/]\d{4})")
            self.invoice_data["supplier_gstin"] = self._extract_regex(full_text, r"GSTIN[:\s]*([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1})")

            # Table Extraction Settings
            table_settings = {
                "vertical_strategy": "lines",
                "horizontal_strategy": "lines",
                "snap_tolerance": 3,
                "join_tolerance": 3,
            }

            for page in pdf.pages:
                # Try with lines first
                tables = page.extract_tables(table_settings)
                if not tables:
                    # Fallback to text-based table extraction if lines are missing
                    tables = page.extract_tables({
                        "vertical_strategy": "text",
                        "horizontal_strategy": "text",
                    })

                for table in tables:
                    if not table or len(table) < 2: continue
                    
                    # Identify column indices
                    header_row_idx = 0
                    col_map = {}
                    
                    # Search for header in first few rows
                    for i in range(min(5, len(table))):
                        current_header = [str(c).lower() if c else "" for c in table[i]]
                        current_map = self._map_columns(current_header)
                        if len(current_map) >= 3: # Need at least 3 columns to be sure
                            col_map = current_map
                            header_row_idx = i
                            break
                    
                    if col_map:
                        last_item = None
                        for row in table[header_row_idx + 1:]:
                            if not any(row): continue
                            
                            name = self._get_col(row, col_map, "name")
                            hsn = self._get_col(row, col_map, "hsn")
                            qty_str = self._get_col(row, col_map, "qty")
                            qty = self._parse_float(qty_str)
                            rate = self._parse_float(self._get_col(row, col_map, "rate"))
                            amount = self._parse_float(self._get_col(row, col_map, "amount"))
                            uom = self._get_col(row, col_map, "uom") or "PCS"

                            # Heuristic for item row: must have HSN or (Name and Qty/Amount)
                            is_item_row = (hsn and len(hsn) >= 4) or (name and (qty > 0 or amount > 0))
                            
                            if is_item_row:
                                item = {
                                    "name": self._clean_text(name),
                                    "hsn": hsn,
                                    "qty": qty,
                                    "uom": uom,
                                    "rate": rate,
                                    "amount": amount
                                }
                                self.invoice_data["items"].append(item)
                                last_item = item
                            elif last_item and name and not hsn and not qty and not amount:
                                # This might be a multi-line description
                                last_item["name"] += " " + self._clean_text(name)

            # Totals Extraction (Fallback to regex if not in table)
            if not self.invoice_data["total_amount"]:
                self.invoice_data["cgst"] = self._parse_float(self._extract_regex(full_text, r"CGST[:\s]*([\d,]+\.\d{2})"))
                self.invoice_data["sgst"] = self._parse_float(self._extract_regex(full_text, r"SGST[:\s]*([\d,]+\.\d{2})"))
                self.invoice_data["igst"] = self._parse_float(self._extract_regex(full_text, r"IGST[:\s]*([\d,]+\.\d{2})"))
                self.invoice_data["total_amount"] = self._parse_float(self._extract_regex(full_text, r"Total[:\s]*([\d,]+\.\d{2})"))

        return self.invoice_data

    def validate(self):
        # HSN Rule: Missing HSN = error
        for item in self.invoice_data["items"]:
            if not item.get("hsn"):
                raise ValueError(f"Missing HSN for item: {item.get('name')}")
        
        if not self.invoice_data["invoice_no"]:
            raise ValueError("Invoice number not found")
        
        if not self.invoice_data["invoice_date"]:
            raise ValueError("Invoice date not found")
        
        if not self.invoice_data["supplier_gstin"]:
            raise ValueError("Supplier GSTIN not found")

        return True

    def validate(self):
        # HSN Rule: Missing HSN = error
        for item in self.invoice_data["items"]:
            if not item.get("hsn"):
                raise ValueError(f"Missing HSN for item: {item.get('name')}")
        
        if not self.invoice_data["invoice_no"]:
            raise ValueError("Invoice number not found")
        
        if not self.invoice_data["invoice_date"]:
            raise ValueError("Invoice date not found")
        
        if not self.invoice_data["supplier_gstin"]:
            raise ValueError("Supplier GSTIN not found")

        return True
