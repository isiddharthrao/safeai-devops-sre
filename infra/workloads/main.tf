terraform {
  required_version = ">= 1.5"
  required_providers {
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "3.6.0"
    }
  }
}

data "terraform_remote_state" "cluster" {
  backend = "local"
  config  = { path = "${path.module}/../cluster/terraform.tfstate" }
}

provider "kubernetes" {
  config_path    = "${path.module}/../cluster/kubeconfig"
  config_context = "kind-${data.terraform_remote_state.cluster.outputs.cluster_name}"
}

resource "kubernetes_namespace_v1" "lab" {
  metadata {
    name = "tiny-http"
  }
}

module "application" {
  source       = "../modules/application"
  cluster_name = data.terraform_remote_state.cluster.outputs.cluster_name
  namespace    = kubernetes_namespace_v1.lab.metadata[0].name
}

module "monitoring" {
  source    = "../modules/monitoring"
  namespace = kubernetes_namespace_v1.lab.metadata[0].name
}
