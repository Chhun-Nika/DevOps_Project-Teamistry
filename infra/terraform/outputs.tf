output "public_ip" {
  description = "Public IPv4 address for the backend VM."
  value       = oci_core_instance.backend.public_ip
}

output "api_dns_record" {
  description = "DNS A record to create later, when an API hostname is selected."
  value       = var.api_domain == "" ? "Set api_domain later, then point it to ${oci_core_instance.backend.public_ip}" : "${var.api_domain} A ${oci_core_instance.backend.public_ip}"
}

output "ssh_command" {
  description = "SSH command template; supply the matching private key path."
  value       = "ssh ubuntu@${oci_core_instance.backend.public_ip}"
}

output "compartment_id" {
  description = "OCID of the new backend compartment."
  value       = oci_identity_compartment.backend.id
}

output "instance_id" {
  description = "OCID of the new backend VM."
  value       = oci_core_instance.backend.id
}
