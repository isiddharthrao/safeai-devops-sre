terraform {
  required_providers {
    kubernetes = { source = "hashicorp/kubernetes" }
  }
}

variable "namespace" { type = string }

locals {
  config = { for name in ["prometheus.yml", "blackbox.yml", "alerts.yml"] : name => file("${path.module}/${name}") }
}

resource "kubernetes_config_map_v1" "monitoring" {
  metadata {
    name      = "health-monitor"
    namespace = var.namespace
  }
  data = local.config
}

resource "kubernetes_service_v1" "prometheus" {
  metadata {
    name      = "prometheus"
    namespace = var.namespace
  }
  spec {
    type     = "NodePort"
    selector = { app = "health-monitor" }
    port {
      port        = 9090
      target_port = 9090
      node_port   = 30090
    }
  }
}
