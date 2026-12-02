resource "kubernetes_deployment_v1" "api" {
  metadata {
    name      = "tiny-http"
    namespace = var.namespace
  }

  spec {
    replicas                  = 2
    min_ready_seconds         = 5
    progress_deadline_seconds = 180
    revision_history_limit    = 3
    selector { match_labels = { app = "tiny-http" } }

    strategy {
      type = "RollingUpdate"
      rolling_update {
        max_unavailable = 0
        max_surge       = 1
      }
    }

    template {
      metadata { labels = { app = "tiny-http" } }
      spec {
        automount_service_account_token  = false
        enable_service_links             = false
        termination_grace_period_seconds = 45
        security_context {
          run_as_non_root = true
          run_as_user     = 1000
          seccomp_profile { type = "RuntimeDefault" }
        }
        container {
          name              = "api"
          image             = local.image
          image_pull_policy = "Never"
          port {
            name           = "http"
            container_port = 8080
          }
          readiness_probe {
            http_get {
              path = "/health"
              port = "http"
            }
            period_seconds  = 1
            timeout_seconds = 1
          }
          lifecycle {
            pre_stop {
              # Serve requests during endpoint removal and retire keep-alive connections.
              exec { command = ["/bin/sh", "-ec", "kill -USR2 1; sleep 8"] }
            }
          }
          resources {
            requests = { cpu = "25m", memory = "32Mi" }
            limits   = { memory = "96Mi" }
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

  depends_on       = [terraform_data.image]
  wait_for_rollout = true
  # A manual rolling restart writes this timestamp onto the pod template.
  lifecycle {
    ignore_changes = [spec[0].template[0].metadata[0].annotations["kubectl.kubernetes.io/restartedAt"]]
  }
  timeouts {
    create = "5m"
    update = "5m"
  }
}
