terraform {
  required_version = ">= 1.5"
  required_providers {
    kind = {
      source  = "tehcyx/kind"
      version = "0.13.0"
    }
  }
}

resource "kind_cluster" "local" {
  name            = var.cluster_name
  node_image      = "kindest/node:v1.37.0@sha256:a1ed56cfb0e7b93589bdf97c8cd566405a265939e3620fc4f5de89adff580ae5"
  kubeconfig_path = abspath("${path.module}/kubeconfig")
  wait_for_ready  = true

  kind_config {
    kind        = "Cluster"
    api_version = "kind.x-k8s.io/v1alpha4"
    node {
      role = "control-plane"
      extra_port_mappings {
        listen_address = "127.0.0.1"
        container_port = 30080
        host_port      = var.api_port
      }
      extra_port_mappings {
        listen_address = "127.0.0.1"
        container_port = 30090
        host_port      = var.monitor_port
      }
    }
  }
}
