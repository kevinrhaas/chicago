#!/bin/bash
# Startup script of the AI 3D batch machine (a Spot g2-standard-4, one L4, in chicago-stream).
# The workflow chicago-4d-ai3d-l4.yml creates it with this script, run_trellis.py and jobs.json as
# metadata and a results bucket path; it installs TRELLIS.2 on first boot (about 30-40 min; a
# saved image can skip that later), runs the batch, copies the results and a DONE mark to the
# bucket, and powers off. The workflow deletes it either way; --max-run-duration ends it at 3 h.
set -euxo pipefail
exec > >(tee -a /var/log/ai3d.log) 2>&1
MD=http://metadata.google.internal/computeMetadata/v1/instance/attributes
md() { curl -sf -H 'Metadata-Flavor: Google' "$MD/$1"; }
OUT=$(md results)                      # gs://bucket/run-id
mark() { echo "$1" | gcloud storage cp - "$OUT/STATUS" || true; }
trap 'gcloud storage cp /var/log/ai3d.log "$OUT/machine.log" || true; mark failed; poweroff' ERR
mark installing
W=/opt/ai3d; mkdir -p $W; cd $W
md run_trellis > run_trellis.py; md jobs > jobs.json
for i in $(seq 1 30); do nvidia-smi && break; sleep 10; done
if [ ! -f /opt/ai3d/.installed ]; then
  # Headers TRELLIS.2's wheels build against (pillow-simd needs zlib and jpeg; OpenCV needs libGL).
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q && apt-get install -y -q build-essential ninja-build git zlib1g-dev libjpeg-dev libpng-dev libgl1 libglib2.0-0 libeigen3-dev
  # Deep Learning VM images carry a CUDA 12 toolkit; TRELLIS.2's setup builds its extensions
  # against it. Conda comes with older images; Miniforge is installed where it is missing.
  export CUDA_HOME=${CUDA_HOME:-$(ls -d /usr/local/cuda-12* 2>/dev/null | sort -V | tail -1)}
  export PATH=$CUDA_HOME/bin:$PATH
  if [ ! -f /opt/conda/etc/profile.d/conda.sh ]; then
    curl -fsSL -o /tmp/mf.sh https://github.com/conda-forge/miniforge/releases/latest/download/Miniforge3-Linux-x86_64.sh
    bash /tmp/mf.sh -b -p /opt/conda
  fi
  git clone -b main --recursive https://github.com/microsoft/TRELLIS.2.git
  cd TRELLIS.2
  source /opt/conda/etc/profile.d/conda.sh
  # Its CUDA extensions import torch while they build, so pip must not build them in isolation
  # (PIP_NO_BUILD_ISOLATION=0 is pip's spelling of --no-build-isolation); flash-attn comes as
  # its released wheel for torch 2.6 / CUDA 12 / Python 3.10 rather than an hour's compile.
  export PIP_NO_BUILD_ISOLATION=0 MAX_JOBS=4 CONDA_ALWAYS_YES=true
  . ./setup.sh --new-env
  pip install pybind11 setuptools wheel ninja packaging cmake scikit-build-core cython numpy   # build deps, no isolation
  pip install "https://github.com/Dao-AILab/flash-attention/releases/download/v2.7.3/flash_attn-2.7.3+cu12torch2.6cxx11abiFALSE-cp310-cp310-linux_x86_64.whl"
  . ./setup.sh --basic --nvdiffrast --nvdiffrec --cumesh --o-voxel --flexgemm
  # TRELLIS.2 reaches DINOv3's blocks as model.layer, the layout of transformers 4.56-4.57;
  # later releases moved them (run 50426384523: "'DINOv3ViTModel' object has no attribute 'layer'").
  pip install "transformers>=4.56,<4.58"
  conda activate trellis2
  pip install "rembg[gpu]" scipy
  touch /opt/ai3d/.installed
  cd $W
fi
source /opt/conda/etc/profile.d/conda.sh; conda activate trellis2
export CUDA_HOME=${CUDA_HOME:-$(ls -d /usr/local/cuda-12* 2>/dev/null | sort -V | tail -1)}
# try 7 was OOM-killed loading the weights: g2-standard-4 has 16 GB of RAM. Swap covers the load peak.
if ! swapon --show | grep -q /swapfile; then fallocate -l 40G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile; fi
# TRELLIS.2 conditions on DINOv3, a gated Hugging Face repo: the workflow leaves a read token
# (secret HF_TOKEN, an account that accepted Meta's DINOv3 licence) beside the results; it is
# read without tracing and removed from the bucket at once.
set +x
HF_TOKEN=$(gcloud storage cat "$OUT/hf_token" 2>/dev/null || true); export HF_TOKEN
gcloud storage rm -q "$OUT/hf_token" >/dev/null 2>&1 || true
set -x
mark running
# Pieces go to the bucket as they are made, so a batch cut short by the run limit keeps its work.
mkdir -p $W/out; gcloud storage rsync -q "$OUT/" $W/out >/dev/null 2>&1 || true   # a new machine after one taken back
rm -f $W/out/STATUS $W/out/hf_token
( while sleep 120; do gcloud storage rsync -q $W/out "$OUT/" >/dev/null 2>&1 || true; done ) &
SYNC=$!
cd $W/TRELLIS.2 && PYTHONPATH=$W/TRELLIS.2 python $W/run_trellis.py $W/jobs.json $W/out
kill $SYNC || true
gcloud storage cp -r $W/out/* "$OUT/"
gcloud storage cp /var/log/ai3d.log "$OUT/machine.log"
mark done
poweroff
