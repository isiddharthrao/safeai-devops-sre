terraform {
  required_version = ">= 1.5"
  required_providers {
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "3.6.0"
    }
  }
}

provider "kubernetes" {
  config_path    = "${path.module}/../cluster/kubeconfig"
  config_context = "kind-tiny-http-lab"
}

resource "kubernetes_namespace_v1" "lab" {
  metadata {
    name = "tiny-http"
  }
}

module "application" {
  source    = "../modules/application"
  namespace = kubernetes_namespace_v1.lab.metadata[0].name
}

module "monitoring" {
  source    = "../modules/monitoring"
  namespace = kubernetes_namespace_v1.lab.metadata[0].name
}
