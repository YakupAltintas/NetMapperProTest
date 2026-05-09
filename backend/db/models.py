from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, JSON, Text
from sqlalchemy.orm import relationship
from .database import Base
from datetime import datetime


class Organization(Base):
    __tablename__ = "organizations"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, index=True)
    description = Column(String, nullable=True)
    org_type = Column(String, nullable=True)       # university, corporate, government, hospital, isp
    contact_person = Column(String, nullable=True)
    contact_email = Column(String, nullable=True)
    contact_phone = Column(String, nullable=True)
    address = Column(String, nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    sites = relationship("Site", back_populates="organization", cascade="all, delete-orphan")
    users = relationship("User", back_populates="organization", cascade="all, delete-orphan")
    devices = relationship("Device", back_populates="organization", cascade="all, delete-orphan")
    snmp_credentials = relationship("SNMPCredential", back_populates="organization", cascade="all, delete-orphan")
    discovery_sessions = relationship("DiscoverySession", back_populates="organization", cascade="all, delete-orphan")
    notification_settings = relationship("NotificationSetting", back_populates="organization", cascade="all, delete-orphan")


class Site(Base):
    __tablename__ = "sites"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    parent_site_id = Column(Integer, ForeignKey("sites.id"), nullable=True)

    name = Column(String, index=True)
    site_type = Column(String, default="branch")   # campus, building, branch, datacenter, department, floor
    location = Column(String, nullable=True)
    description = Column(String, nullable=True)

    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization", back_populates="sites")
    parent_site = relationship("Site", remote_side=[id], backref="children")
    segments = relationship("Segment", back_populates="site", cascade="all, delete-orphan")
    devices = relationship("Device", back_populates="site")
    snmp_credentials = relationship("SNMPCredential", back_populates="site")
    discovery_sessions = relationship("DiscoverySession", back_populates="site")


class Segment(Base):
    __tablename__ = "segments"

    id = Column(Integer, primary_key=True, index=True)
    site_id = Column(Integer, ForeignKey("sites.id"), nullable=False)

    name = Column(String)
    network_range = Column(String, nullable=True)   # CIDR: "10.1.1.0/24"
    vlan_id = Column(Integer, nullable=True)
    gateway_ip = Column(String, nullable=True)
    description = Column(String, nullable=True)

    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    site = relationship("Site", back_populates="segments")
    devices = relationship("Device", back_populates="segment")


class DiscoverySession(Base):
    __tablename__ = "discovery_sessions"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    site_id = Column(Integer, ForeignKey("sites.id"), nullable=True)
    segment_id = Column(Integer, ForeignKey("segments.id"), nullable=True)

    status = Column(String, default="idle")  # idle, running, paused, finished
    seed_ip = Column(String, nullable=True)
    scan_scope = Column(String, default="organization")  # organization, site, segment

    unknown_devices = Column(JSON, default=list)
    current_topology = Column(JSON, default=list)

    start_time = Column(DateTime, default=datetime.utcnow)
    last_update = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization", back_populates="discovery_sessions")
    site = relationship("Site", back_populates="discovery_sessions")


class Device(Base):
    __tablename__ = "devices"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    site_id = Column(Integer, ForeignKey("sites.id"), nullable=True)
    segment_id = Column(Integer, ForeignKey("segments.id"), nullable=True)

    ip = Column(String, index=True)
    mac = Column(String, index=True)
    hostname = Column(String, nullable=True)
    vendor = Column(String, nullable=True)
    os_family = Column(String, nullable=True)
    os_accuracy = Column(Integer, nullable=True)
    device_type = Column(String, default="generic")

    is_online = Column(Boolean, default=True)
    last_seen = Column(DateTime, default=datetime.utcnow)
    first_seen = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization", back_populates="devices")
    site = relationship("Site", back_populates="devices")
    segment = relationship("Segment", back_populates="devices")
    services = relationship("Service", back_populates="device", cascade="all, delete-orphan")
    snmp_info = relationship("SNMPInfo", uselist=False, back_populates="device", cascade="all, delete-orphan")
    monitors = relationship("Monitor", back_populates="device", cascade="all, delete-orphan")


class Service(Base):
    __tablename__ = "services"

    id = Column(Integer, primary_key=True, index=True)
    device_id = Column(Integer, ForeignKey("devices.id"))
    port = Column(Integer)
    protocol = Column(String)
    service_name = Column(String)
    version = Column(String, nullable=True)
    state = Column(String)

    device = relationship("Device", back_populates="services")


class SNMPInfo(Base):
    __tablename__ = "snmp_info"

    id = Column(Integer, primary_key=True, index=True)
    device_id = Column(Integer, ForeignKey("devices.id"))
    sys_descr = Column(String, nullable=True)
    sys_object_id = Column(String, nullable=True)
    uptime = Column(String, nullable=True)
    location = Column(String, nullable=True)
    contact = Column(String, nullable=True)

    interfaces = Column(JSON, nullable=True)

    device = relationship("Device", back_populates="snmp_info")
    network_interfaces = relationship("NetworkInterface", back_populates="snmp_info", cascade="all, delete-orphan")


class NetworkInterface(Base):
    __tablename__ = "network_interfaces"

    id = Column(Integer, primary_key=True, index=True)
    snmp_info_id = Column(Integer, ForeignKey("snmp_info.id"), nullable=False)

    if_index = Column(Integer)
    name = Column(String)
    description = Column(String, nullable=True)
    type = Column(String, nullable=True)
    mac_address = Column(String, nullable=True)
    mtu = Column(Integer, nullable=True)
    speed = Column(String, nullable=True)

    admin_status = Column(String, default="up")
    oper_status = Column(String, default="up")

    in_octets = Column(String, nullable=True)
    out_octets = Column(String, nullable=True)
    in_errors = Column(Integer, default=0)
    out_errors = Column(Integer, default=0)

    last_updated = Column(DateTime, default=datetime.utcnow)

    snmp_info = relationship("SNMPInfo", back_populates="network_interfaces")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=True)

    username = Column(String, unique=True, index=True)
    email = Column(String, unique=True, index=True, nullable=True)
    hashed_password = Column(String)
    role = Column(String, default="viewer")
    is_superuser = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization", back_populates="users")
    audit_logs = relationship("AuditLog", back_populates="user")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    action = Column(String)
    target = Column(String, nullable=True)
    details = Column(String, nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="audit_logs")


class SNMPCredential(Base):
    __tablename__ = "snmp_credentials"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    site_id = Column(Integer, ForeignKey("sites.id"), nullable=True)

    name = Column(String)
    version = Column(Integer, default=2)
    community = Column(String, nullable=True)

    username = Column(String, nullable=True)
    auth_key = Column(String, nullable=True)
    priv_key = Column(String, nullable=True)
    auth_proto = Column(String, default="SHA")
    priv_proto = Column(String, default="AES")

    target_ip = Column(String, nullable=True)
    connection_type = Column(String, default="SNMP")

    organization = relationship("Organization", back_populates="snmp_credentials")
    site = relationship("Site", back_populates="snmp_credentials")


class Monitor(Base):
    __tablename__ = "monitors"

    id = Column(Integer, primary_key=True, index=True)
    device_id = Column(Integer, ForeignKey("devices.id"))
    type = Column(String)
    name = Column(String)
    target = Column(String)
    interval = Column(Integer, default=60)

    status = Column(String, default="UNKNOWN")
    latency = Column(Integer, nullable=True)
    last_checked = Column(DateTime, default=datetime.utcnow)

    device = relationship("Device", back_populates="monitors")


class NotificationSetting(Base):
    __tablename__ = "notification_settings"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)

    name = Column(String)
    type = Column(String)

    email_to = Column(String, nullable=True)
    webhook_url = Column(String, nullable=True)

    trigger_device_down = Column(Boolean, default=True)
    trigger_device_up = Column(Boolean, default=False)
    trigger_high_latency = Column(Boolean, default=False)
    trigger_discovery_finished = Column(Boolean, default=True)

    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization", back_populates="notification_settings")


class NotificationLog(Base):
    __tablename__ = "notification_logs"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    setting_id = Column(Integer, ForeignKey("notification_settings.id"), nullable=True)

    title = Column(String)
    message = Column(String)
    recipient = Column(String)
    status = Column(String)
    error_message = Column(String, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization")
    setting = relationship("NotificationSetting")


class DeviceLog(Base):
    __tablename__ = "device_logs"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    device_id = Column(Integer, ForeignKey("devices.id"), nullable=True)

    device_ip = Column(String, index=True)
    hostname = Column(String, nullable=True)

    category = Column(String, index=True)
    severity = Column(String, index=True)

    message = Column(String)

    raw = Column(String, nullable=True)
    details = Column(JSON, nullable=True)

    cef = Column(String, nullable=True)

    timestamp = Column(DateTime, default=datetime.utcnow, index=True)

    organization = relationship("Organization")
    device = relationship("Device")


class LogAnalysisResult(Base):
    __tablename__ = "log_analysis_results"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    source_type = Column(String, nullable=False)
    source_params = Column(JSON, nullable=True)
    file_name = Column(String, nullable=True)

    statistics = Column(JSON, nullable=False)
    analysis = Column(JSON, nullable=False)
    feedback = Column(JSON, nullable=False)

    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    organization = relationship("Organization")
    user = relationship("User")


class SimulationNetwork(Base):
    __tablename__ = "simulation_networks"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=True)

    name = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    network_data = Column(JSON, nullable=False)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User")
    organization = relationship("Organization")
