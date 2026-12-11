#!/usr/bin/env bash
set -euo pipefail

# Bootstrap an Oracle Cloud Always Free Ubuntu (22.04/24.04) VM (ARM64 or AMD64)
# for Mehar for Eyes Hybrid Backend (Postgres + Go API + Caddy HTTPS).

if [ "${EUID}" -eq 0 ]; then
  SUDO=""
  TARGET_USER="${SUDO_USER:-ubuntu}"
else
  SUDO="sudo"
  TARGET_USER="${USER}"
fi

echo "==> 1/5 Ensuring 2 GB swapfile exists (prevents OOM during Go builds on 1 GB VMs)"
if ! swapon --show | grep -q '/swapfile'; then
  ${SUDO} fallocate -l 2G /swapfile || ${SUDO} dd if=/dev/zero of=/swapfile bs=1M count=2048
  ${SUDO} chmod 600 /swapfile
  ${SUDO} mkswap /swapfile
  ${SUDO} swapon /swapfile
  if ! grep -q '^/swapfile ' /etc/fstab; then
    echo '/swapfile none swap sw 0 0' | ${SUDO} tee -a /etc/fstab >/dev/null
  fi
fi

echo "==> 2/5 Installing Docker Engine + Docker Compose plugin"
${SUDO} apt-get update -y
${SUDO} apt-get install -y ca-certificates curl gnupg lsb-release git

if ! command -v docker >/dev/null 2>&1; then
  ${SUDO} install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | ${SUDO} gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  ${SUDO} chmod a+r /etc/apt/keyrings/docker.gpg
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
    $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
    ${SUDO} tee /etc/apt/sources.list.d/docker.list >/dev/null
  ${SUDO} apt-get update -y
  ${SUDO} apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi

${SUDO} usermod -aG docker "${TARGET_USER}" || true
${SUDO} systemctl enable --now docker

echo "==> 3/5 Opening HTTP (80) and HTTPS (443) in Ubuntu firewall / Oracle iptables"
open_iptables_port() {
  local proto="$1"
  local port="$2"
  if ! ${SUDO} iptables -C INPUT -p "${proto}" --dport "${port}" -m state --state NEW -j ACCEPT 2>/dev/null; then
    # Insert before Oracle's default REJECT rule if present, otherwise append
    local reject_line
    reject_line=$(${SUDO} iptables -L INPUT --line-numbers -n | awk '/REJECT/ {print $1; exit}')
    if [ -n "${reject_line}" ]; then
      ${SUDO} iptables -I INPUT "${reject_line}" -p "${proto}" --dport "${port}" -m state --state NEW -j ACCEPT
    else
      ${SUDO} iptables -A INPUT -p "${proto}" --dport "${port}" -m state --state NEW -j ACCEPT
    fi
  fi
}

open_iptables_port tcp 80
open_iptables_port tcp 443
open_iptables_port udp 443

if command -v ufw >/dev/null 2>&1 && ${SUDO} ufw status | grep -q "Status: active"; then
  ${SUDO} ufw allow 80/tcp
  ${SUDO} ufw allow 443/tcp
  ${SUDO} ufw allow 443/udp
fi

if ! dpkg -s netfilter-persistent >/dev/null 2>&1; then
  DEBIAN_FRONTEND=noninteractive ${SUDO} apt-get install -y iptables-persistent netfilter-persistent
fi
${SUDO} netfilter-persistent save || true

echo "==> 4/5 Preparing /opt/mehar-for-eyes and /opt/mehar-backups"
${SUDO} mkdir -p /opt/mehar-for-eyes /opt/mehar-backups
${SUDO} chown -R "${TARGET_USER}:${TARGET_USER}" /opt/mehar-for-eyes /opt/mehar-backups

echo "==> 5/5 Setup complete!"
echo "IMPORTANT: Also open ports 80 and 443 in your Oracle Cloud VCN Subnet Security List."
echo "Next: log out and back in (so docker group applies), then clone your repo into /opt/mehar-for-eyes."
