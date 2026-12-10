# OCI backend foundation

This directory is the standalone Terraform root for the fresh backend deployment. It defines a new Teamistry-only compartment, network, and one new Ubuntu ARM64 VM with 1 OCPU, 12 GB RAM, and a 50 GB boot volume. It does not import or reuse earlier Terraform state or infrastructure, and it must never target VMs or resources belonging to other OCI users or projects.

All resources created by this configuration must be inside the new Teamistry compartment. The availability-domain and Ubuntu-image lookups are read-only. Review each Terraform plan and confirm it contains no existing VM or other project's resources before applying it.

Terraform authenticates through the operator's local OCI CLI profile in `~/.oci/config`. Keep that profile's API private key outside this repository. The VM receives only the SSH public key; keep its matching private key on the operator's machine.

## Configure inputs

1. Install Terraform and configure the OCI CLI API signing key profile.
2. Copy `terraform.tfvars.example` to `terraform.tfvars` and set the tenancy OCID, local SSH public-key path, restricted SSH source CIDR, and API hostname.
3. Keep `terraform.tfvars` and Terraform state private. The repository `.gitignore` excludes both.

The example address `203.0.113.10/32` is documentation-only. Replace it with the approved administrator's current public IP in `/32` format.

## Plan and provision

Run from this directory. The state created here belongs only to this fresh deployment; do not initialize Terraform from the old nested directory or point this root at another state.

```sh
terraform init
terraform fmt -check
terraform validate
terraform plan -out=tfplan
terraform show tfplan
```

Review the plan and confirm current tenancy capacity, credit eligibility, and the approved spending ceiling with the tenancy administrator before applying. Apply only the reviewed saved plan:

```sh
terraform apply tfplan
```

Do not run `terraform apply` or `terraform destroy` until the plan has been reviewed and the project member and tenancy administrator have approved the resource and cost impact. The new compartment does not create a separate billing or free-tier allowance.

## After provisioning

- Check `/var/log/teamistry-bootstrap.log` and `/var/log/cloud-init-output.log` to confirm the Docker setup completed.
- Use `terraform output public_ip` to configure the API DNS A record.
- Allow DNS to resolve, then install the production environment file and deploy the backend Compose stack using the repository's deployment instructions.
- Keep PostgreSQL, RabbitMQ, and backend service ports private; only Caddy's HTTP/HTTPS ports should be public.
- Back up application data off the VM before destructive operations.
