variable "cluster_name" {
  type    = string
  default = "tiny-http-lab"
}

variable "api_port" {
  type    = number
  default = 18080
}

variable "monitor_port" {
  type    = number
  default = 19090
}
