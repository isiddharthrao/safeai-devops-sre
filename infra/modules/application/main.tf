terraform {
  required_providers {
    kubernetes = { source = "hashicorp/kubernetes" }
  }
}

variable "namespace" { type = string }
variable "cluster_name" { type = string }

locals {
  root    = abspath("${path.module}/../../..")
  sources = sort(concat(["Dockerfile", ".dockerignore", "package.json"], tolist(fileset(local.root, "src/*.js"))))
  digest  = sha256(jsonencode({ for path in local.sources : path => filesha256("${local.root}/${path}") }))
  image   = "tiny-http-service:${substr(local.digest, 0, 16)}"
}

resource "terraform_data" "image" {
  triggers_replace = local.digest
  provisioner "local-exec" {
    working_dir = local.root
    environment = {
      CLUSTER_NAME = var.cluster_name
      IMAGE        = local.image
      VERSION      = jsondecode(file("${local.root}/package.json")).version
    }
    command = <<-SH
      set -eu
      docker build --provenance=false --build-arg VERSION="$VERSION" -t "$IMAGE" .
      kind load docker-image --name "$CLUSTER_NAME" "$IMAGE"
    SH
  }
}

resource "kubernetes_service_v1" "api" {
  metadata {
    name      = "tiny-http"
    namespace = var.namespace
  }
  spec {
    type     = "NodePort"
    selector = { app = "tiny-http" }
    port {
      port        = 8080
      target_port = 8080
      node_port   = 30080
    }
  }
}
