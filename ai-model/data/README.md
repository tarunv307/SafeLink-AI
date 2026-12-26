# SafeLink AI — IMU Dataset Provenance & Collection

## Dataset Provenance

- **Current Status:** Physical field crash recordings from the SafeLink AI rover have **not** been collected yet.
- **Benchmark Dataset (`imu_benchmark.csv`):** Generated via `generate_benchmark_dataset.py` using rigid-body IMU kinematics (1g gravity vector, road vibration noise, speed-bump impulses, lateral collision deceleration spikes, and rollover orientation inversion).
- **Important Honesty Note:** Evaluation metrics reported on `imu_benchmark.csv` measure classifier separability on **synthetic benchmark kinematics** (`SIMULATED_TRAINING_BENCHMARK`), **not** real-world vehicle crash survival rates.

## Collecting Real MPU6050 Bench Data

Once your ESP32 + MPU6050 bench hardware is wired:
1. Flash `hardware/module-tests/test_mpu6050.ino`.
2. Capture normal driving, gentle taps, and controlled tilt samples via `collect_serial_imu.py` (or serial log).
3. Retrain `train_model.py --dataset data/real_imu_dataset.csv`.
