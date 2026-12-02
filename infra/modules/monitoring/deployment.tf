resource "kubernetes_deployment_v1" "monitor" {
  metadata {
    name      = "health-monitor"
    namespace = var.namespace
  }

  spec {
    replicas = 1
    selector { match_labels = { app = "health-monitor" } }
    template {
      metadata {
        labels      = { app = "health-monitor" }
        annotations = { config-hash = sha256(jsonencode(local.config)) }
      }
      spec {
        automount_service_account_token = false
        enable_service_links            = false
        security_context {
          run_as_non_root = true
          run_as_user     = 65534
          fs_group        = 65534
          seccomp_profile { type = "RuntimeDefault" }
        }
        volume {
          name = "config"
          config_map { name = kubernetes_config_map_v1.monitoring.metadata[0].name }
        }
        volume {
          name = "data"
          empty_dir { size_limit = "128Mi" }
        }

        container {
          name  = "prometheus"
          image = "prom/prometheus:v3.16.0"
          args = [
            "--config.file=/config/prometheus.yml",
            "--storage.tsdb.path=/prometheus",
            "--storage.tsdb.retention.time=6h",
            "--storage.tsdb.retention.size=64MB",
          ]
          port {
            name           = "http"
            container_port = 9090
          }
          readiness_probe {
            http_get {
              path = "/-/ready"
              port = "http"
            }
          }
          volume_mount {
            name       = "config"
            mount_path = "/config"
            read_only  = true
          }
          volume_mount {
            name       = "data"
            mount_path = "/prometheus"
          }
          security_context {
            allow_privilege_escalation = false
            read_only_root_filesystem  = true
            capabilities { drop = ["ALL"] }
          }
        }

        container {
          name  = "blackbox"
          image = "prom/blackbox-exporter:v0.29.1"
          args  = ["--config.file=/config/blackbox.yml", "--web.listen-address=127.0.0.1:9115"]
          volume_mount {
            name       = "config"
            mount_path = "/config"
            read_only  = true
          }
          security_context {
            allow_privilege_escalation = false
            read_only_root_filesystem  = true
            capabilities { drop = ["ALL"] }
          }
        }
      }
    }
  }
  wait_for_rollout = true
  timeouts {
    create = "5m"
    update = "5m"
  }
}
