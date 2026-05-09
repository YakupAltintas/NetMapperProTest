import pandas as pd
from sqlalchemy.orm import Session
from db.models import Device, Monitor
from io import BytesIO
from datetime import datetime

class ReportService:
    @staticmethod
    def generate_inventory_excel(db: Session, organization_id: int) -> BytesIO:
        """
        Generates an Excel file containing device inventory for a specific organization.
        Returns a BytesIO object.
        """
        # Fetch Data
        devices = db.query(Device).filter(Device.organization_id == organization_id).all()
        
        # Prepare Data for DataFrame
        data = []
        for device in devices:
            data.append({
                "IP Address": device.ip,
                "Hostname": device.hostname or "N/A",
                "MAC Address": device.mac or "N/A",
                "Vendor": device.vendor or "Unknown",
                "Type": device.device_type,
                "OS": device.os_family or "Unknown",
                "Status": "Online" if device.is_online else "Offline",
                "Last Seen": device.last_seen.strftime("%Y-%m-%d %H:%M:%S") if device.last_seen else "Never"
            })
            
        df = pd.DataFrame(data)
        
        # Create Excel File in Memory
        output = BytesIO()
        with pd.ExcelWriter(output, engine='openpyxl') as writer:
            df.to_excel(writer, index=False, sheet_name='Device Inventory')
            
            # Auto-adjust column width (Basic approximation)
            worksheet = writer.sheets['Device Inventory']
            for idx, col in enumerate(df.columns):
                max_len = max(
                    df[col].astype(str).map(len).max(),
                    len(col)
                ) + 2
                worksheet.column_dimensions[chr(65 + idx)].width = min(max_len, 50)
                
        output.seek(0)
        return output

    @staticmethod
    def generate_health_excel(db: Session, organization_id: int) -> BytesIO:
        """
        Generates an Excel file containing monitor health status.
        """
        monitors = db.query(Monitor).join(Device).filter(Device.organization_id == organization_id).all()
        
        data = []
        for monitor in monitors:
            data.append({
                "Monitor Name": monitor.name,
                "Target Device": monitor.device.ip,
                "Type": monitor.type,
                "Target": monitor.target,
                "Status": monitor.status,
                "Latency (ms)": monitor.latency,
                "Last Checked": monitor.last_checked.strftime("%Y-%m-%d %H:%M:%S") if monitor.last_checked else "Never"
            })
            
        df = pd.DataFrame(data)
        output = BytesIO()
        
        with pd.ExcelWriter(output, engine='openpyxl') as writer:
            df.to_excel(writer, index=False, sheet_name='System Health')
            
        output.seek(0)
        return output

