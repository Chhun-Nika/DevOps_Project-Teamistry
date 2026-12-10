variable "tenancy_ocid" {
  description = "OCI tenancy OCID used as the parent for the project compartment."
  type        = string
}

variable "region" {
  description = "OCI home region for this deployment."
  type        = string
  default     = "ap-singapore-1"
}

variable "compartment_name" {
  description = "Name of the new compartment dedicated to this backend deployment."
  type        = string
  default     = "teamistry-backend-fresh"
}

variable "availability_domain_index" {
  description = "Zero-based availability-domain index in the selected region."
  type        = number
  default     = 0
}

variable "shape" {
  description = "ARM compute shape for the backend VM."
  type        = string
  default     = "VM.Standard.A1.Flex"

  validation {
    condition     = var.shape == "VM.Standard.A1.Flex"
    error_message = "This deployment plan uses VM.Standard.A1.Flex."
  }
}

variable "ocpus" {
  description = "OCPU count for the backend VM."
  type        = number
  default     = 1

  validation {
    condition     = var.ocpus == 1
    error_message = "The agreed initial VM size is 1 OCPU."
  }
}

variable "memory_gb" {
  description = "Memory in GB for the backend VM."
  type        = number
  default     = 12

  validation {
    condition     = var.memory_gb == 12
    error_message = "The agreed initial VM size is 12 GB RAM."
  }
}

variable "boot_volume_gb" {
  description = "Boot volume size in GB. Application and database volumes reside on this disk."
  type        = number
  default     = 50

  validation {
    condition     = var.boot_volume_gb == 50
    error_message = "The agreed boot volume size is 50 GB."
  }
}

variable "ssh_public_key_path" {
  description = "Local path to the SSH public key that OCI will install for the ubuntu account."
  type        = string
}

variable "admin_cidr" {
  description = "Public IPv4 CIDR allowed to SSH to the VM, normally a single address ending in /32."
  type        = string

  validation {
    condition     = can(cidrhost(var.admin_cidr, 0)) && var.admin_cidr != "0.0.0.0/0"
    error_message = "Use a valid, restricted SSH CIDR. Do not allow SSH from 0.0.0.0/0."
  }
}

variable "api_domain" {
  description = "Optional DNS hostname for the public API. Set this before configuring Caddy and HTTPS."
  type        = string
  default     = ""
}
