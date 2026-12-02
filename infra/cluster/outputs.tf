output "cluster_name" {
  value = kind_cluster.local.name
}

output "api_url" {
  value = "http://127.0.0.1:${var.api_port}"
}

output "monitor_url" {
  value = "http://127.0.0.1:${var.monitor_port}"
}
