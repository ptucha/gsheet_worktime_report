variable "TAG" {
  default = "latest"
}

group "default" {
  targets = ["app"]
}

target "app" {
  context    = "."
  dockerfile = "Dockerfile"
  tags       = ["gsheet-worktime-report:${TAG}"]
  # platforms = ["linux/amd64", "linux/arm64"]
}
