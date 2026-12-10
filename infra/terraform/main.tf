data "oci_identity_availability_domains" "region" {
  compartment_id = var.tenancy_ocid
}

data "oci_core_images" "ubuntu_arm64" {
  compartment_id           = var.tenancy_ocid
  operating_system         = "Canonical Ubuntu"
  operating_system_version = "24.04"
  shape                    = var.shape
  sort_by                  = "TIMECREATED"
  sort_order               = "DESC"
}

locals {
  availability_domain = data.oci_identity_availability_domains.region.availability_domains[var.availability_domain_index].name
}

resource "oci_identity_compartment" "backend" {
  compartment_id = var.tenancy_ocid
  name           = var.compartment_name
  description    = "Standalone Teamistry backend deployment managed by Terraform"
  enable_delete  = true
}

resource "oci_core_vcn" "backend" {
  compartment_id = oci_identity_compartment.backend.id
  display_name   = "teamistry-backend-vcn"
  cidr_blocks    = ["10.20.0.0/16"]
  dns_label      = "teamistry"
}

resource "oci_core_internet_gateway" "backend" {
  compartment_id = oci_identity_compartment.backend.id
  vcn_id         = oci_core_vcn.backend.id
  display_name   = "teamistry-backend-igw"
  enabled        = true
}

resource "oci_core_route_table" "public" {
  compartment_id = oci_identity_compartment.backend.id
  vcn_id         = oci_core_vcn.backend.id
  display_name   = "teamistry-backend-public-route"

  route_rules {
    destination       = "0.0.0.0/0"
    destination_type  = "CIDR_BLOCK"
    network_entity_id = oci_core_internet_gateway.backend.id
  }
}

resource "oci_core_security_list" "public" {
  compartment_id = oci_identity_compartment.backend.id
  vcn_id         = oci_core_vcn.backend.id
  display_name   = "teamistry-backend-public-security"

  ingress_security_rules {
    protocol    = "6"
    source      = var.admin_cidr
    source_type = "CIDR_BLOCK"
    description = "SSH from the approved administrator address"

    tcp_options {
      min = 22
      max = 22
    }
  }

  ingress_security_rules {
    protocol    = "6"
    source      = "0.0.0.0/0"
    source_type = "CIDR_BLOCK"
    description = "HTTP for HTTPS certificate issuance and redirect"

    tcp_options {
      min = 80
      max = 80
    }
  }

  ingress_security_rules {
    protocol    = "6"
    source      = "0.0.0.0/0"
    source_type = "CIDR_BLOCK"
    description = "HTTPS public API ingress"

    tcp_options {
      min = 443
      max = 443
    }
  }

  egress_security_rules {
    protocol         = "all"
    destination      = "0.0.0.0/0"
    destination_type = "CIDR_BLOCK"
    description      = "Outbound package, image, OAuth, and certificate traffic"
  }
}

resource "oci_core_subnet" "public" {
  compartment_id    = oci_identity_compartment.backend.id
  vcn_id            = oci_core_vcn.backend.id
  display_name      = "teamistry-backend-public-subnet"
  cidr_block        = "10.20.1.0/24"
  dns_label         = "public"
  route_table_id    = oci_core_route_table.public.id
  security_list_ids = [oci_core_security_list.public.id]
}

resource "oci_core_instance" "backend" {
  compartment_id      = oci_identity_compartment.backend.id
  availability_domain = local.availability_domain
  display_name        = "teamistry-backend-vm"
  shape               = var.shape

  shape_config {
    ocpus         = var.ocpus
    memory_in_gbs = var.memory_gb
  }

  source_details {
    source_type             = "image"
    source_id               = data.oci_core_images.ubuntu_arm64.images[0].id
    boot_volume_size_in_gbs = var.boot_volume_gb
  }

  create_vnic_details {
    subnet_id        = oci_core_subnet.public.id
    assign_public_ip = true
    hostname_label   = "teamistrybackend"
  }

  metadata = {
    ssh_authorized_keys = file(pathexpand(var.ssh_public_key_path))
    user_data           = filebase64("${path.module}/cloud-init.yaml")
  }
}
