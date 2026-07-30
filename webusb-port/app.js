// Main Application Logic
class ShofEL2App {
    constructor() {
        this.selectedOperation = null;
        this.debugMode = false;
        this.initUI();
    }

    initUI() {
        // Device connection buttons
        document.getElementById('connectBtn').addEventListener('click', () => this.connectDevice());
        document.getElementById('disconnectBtn').addEventListener('click', () => this.disconnectDevice());

        // Operation buttons
        document.querySelectorAll('.op-btn').forEach(btn => {
            btn.addEventListener('click', () => this.selectOperation(btn.dataset.op));
        });

        // Configuration buttons
        document.getElementById('executeBtn').addEventListener('click', () => this.executeOperation());
        document.getElementById('cancelBtn').addEventListener('click', () => this.cancelOperation());

        // File uploads
        document.getElementById('intermezzoFile').addEventListener('change', (e) => this.loadIntermezzo(e));
        document.getElementById('payloadFile').addEventListener('change', (e) => this.loadPayload(e));

        // Log clear
        document.getElementById('clearLogBtn').addEventListener('click', () => this.clearLog());

        // Check WebUSB support
        if (!navigator.usb) {
            this.log('WebUSB is not supported in this browser. Please use Chrome or Edge.', 'error');
        }
    }

    log(message, type = 'info') {
        const logContainer = document.getElementById('logContainer');
        const entry = document.createElement('div');
        entry.className = `log-entry ${type}`;
        entry.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
        logContainer.appendChild(entry);
        logContainer.scrollTop = logContainer.scrollHeight;
    }

    clearLog() {
        document.getElementById('logContainer').innerHTML = '';
        this.log('Log cleared.');
    }

    updateDeviceStatus(connected) {
        const statusBox = document.getElementById('deviceStatus');
        const statusText = statusBox.querySelector('.status-text');
        const connectBtn = document.getElementById('connectBtn');
        const disconnectBtn = document.getElementById('disconnectBtn');

        if (connected) {
            statusBox.className = 'status-box connected';
            statusText.textContent = `Connected: ${usbDevice.getDeviceName()}`;
            connectBtn.disabled = true;
            disconnectBtn.disabled = false;
        } else {
            statusBox.className = 'status-box disconnected';
            statusText.textContent = 'Not Connected';
            connectBtn.disabled = false;
            disconnectBtn.disabled = true;
        }
    }

    async connectDevice() {
        try {
            this.log('Waiting for T124 device in RCM mode...', 'info');
            this.log('Trying Jetson TK1 (0x7140), Shield TK1 (0x7f40), Jibo (0x7740)...', 'info');
            this.log('Note: If connection fails, the device may be in use by another process.', 'warning');
            this.log('Try disconnecting/reconnecting the USB cable or closing other USB tools.', 'warning');

            await usbDevice.connect();
            this.updateDeviceStatus(true);
            this.log('T124 in RCM mode connected.', 'success');

            // Read chip ID
            const chipId = await rcmHandler.readChipID(this.debugMode);
            this.log(`Chip ID: ${rcmHandler.toHexString(chipId)}`, 'info');

            // Clear halt
            await rcmHandler.clearHalt();

        } catch (error) {
            this.log(`Connection failed: ${error.message}`, 'error');
            this.updateDeviceStatus(false);
            
            if (error.message.includes('Access denied')) {
                this.log('The device is likely in use by another process.', 'error');
                this.log('Try: 1) Unplug/replug the device, 2) Close other USB tools, 3) Put device back in RCM mode', 'error');
            }
        }
    }

    async disconnectDevice() {
        try {
            await usbDevice.disconnect();
            this.updateDeviceStatus(false);
            this.log('Device disconnected.', 'info');
        } catch (error) {
            this.log(`Disconnect failed: ${error.message}`, 'error');
        }
    }

    selectOperation(op) {
        // Update UI
        document.querySelectorAll('.op-btn').forEach(btn => btn.classList.remove('selected'));
        document.querySelector(`[data-op="${op}"]`).classList.add('selected');

        this.selectedOperation = op;
        this.showConfigForOperation(op);
    }

    showConfigForOperation(op) {
        const configSection = document.getElementById('configSection');
        const configTitle = document.getElementById('configTitle');
        const configFields = document.getElementById('configFields');

        configFields.innerHTML = '';
        configSection.style.display = 'block';

        switch (op) {
            case 'PAYLOAD':
                configTitle.textContent = 'Boot Payload Configuration';
                configFields.innerHTML = `
                    <div class="config-field">
                        <label>Entry Mode:</label>
                        <select id="entryMode">
                            <option value="thumb">Thumb (default)</option>
                            <option value="arm">ARM</option>
                        </select>
                    </div>
                `;
                break;

            case 'MEM_DUMP':
                configTitle.textContent = 'Memory Dump Configuration';
                configFields.innerHTML = `
                    <div class="config-field">
                        <label>Start Address (hex):</label>
                        <input type="text" id="dumpStart" placeholder="0x40000000" value="0x40000000">
                    </div>
                    <div class="config-field">
                        <label>Length (hex, bytes):</label>
                        <input type="text" id="dumpLength" placeholder="0x1000" value="0x1000">
                    </div>
                `;
                break;

            case 'EMMC_READ':
                configTitle.textContent = 'eMMC Read Configuration';
                configFields.innerHTML = `
                    <div class="config-field">
                        <label>Start Sector (hex):</label>
                        <input type="text" id="emmcStart" placeholder="0x0" value="0x0">
                    </div>
                    <div class="config-field">
                        <label>Number of Sectors (hex):</label>
                        <input type="text" id="emmcNumSectors" placeholder="0x1" value="0x1">
                    </div>
                `;
                break;

            case 'EMMC_WRITE':
                configTitle.textContent = 'eMMC Write Configuration';
                configFields.innerHTML = `
                    <div class="config-field">
                        <label>Start Sector (hex):</label>
                        <input type="text" id="emmcStart" placeholder="0x0" value="0x0">
                    </div>
                    <div class="config-field">
                        <label>Data File:</label>
                        <input type="file" id="emmcDataFile" accept=".bin,.img">
                    </div>
                `;
                break;

            case 'EMMC_ERASE':
                configTitle.textContent = 'eMMC Erase Configuration';
                configFields.innerHTML = `
                    <div class="config-field">
                        <label>Start Sector (hex):</label>
                        <input type="text" id="emmcStart" placeholder="0x0" value="0x0">
                    </div>
                    <div class="config-field">
                        <label>End Sector (hex):</label>
                        <input type="text" id="emmcEnd" placeholder="0x1" value="0x1">
                    </div>
                `;
                break;

            case 'READ_FUSES':
                configTitle.textContent = 'Read Fuses';
                configFields.innerHTML = '<p>This will dump the T124 fuses and display them.</p>';
                break;

            default:
                configTitle.textContent = `${op} Configuration`;
                configFields.innerHTML = '<p>No additional configuration needed.</p>';
        }
    }

    cancelOperation() {
        this.selectedOperation = null;
        document.querySelectorAll('.op-btn').forEach(btn => btn.classList.remove('selected'));
        document.getElementById('configSection').style.display = 'none';
    }

    async loadIntermezzo(event) {
        const file = event.target.files[0];
        if (!file) return;

        try {
            const arrayBuffer = await file.arrayBuffer();
            rcmHandler.setIntermezzo(arrayBuffer);
            document.getElementById('intermezzoStatus').textContent = 'Loaded';
            document.getElementById('intermezzoStatus').classList.add('loaded');
            this.log(`Intermezzo loaded: ${file.name} (${arrayBuffer.byteLength} bytes)`, 'success');
        } catch (error) {
            this.log(`Failed to load intermezzo: ${error.message}`, 'error');
        }
    }

    async loadPayload(event) {
        const file = event.target.files[0];
        if (!file) return;

        try {
            const arrayBuffer = await file.arrayBuffer();
            rcmHandler.setPayload(arrayBuffer);
            document.getElementById('payloadStatus').textContent = 'Loaded';
            document.getElementById('payloadStatus').classList.add('loaded');
            this.log(`Payload loaded: ${file.name} (${arrayBuffer.byteLength} bytes)`, 'success');
        } catch (error) {
            this.log(`Failed to load payload: ${error.message}`, 'error');
        }
    }

    showProgress(show) {
        document.getElementById('progressSection').style.display = show ? 'block' : 'none';
    }

    updateProgress(percent) {
        document.getElementById('progressFill').style.width = `${percent}%`;
        document.getElementById('progressText').textContent = `${percent.toFixed(1)}%`;
    }

    async executeOperation() {
        if (!this.selectedOperation) {
            this.log('No operation selected', 'error');
            return;
        }

        if (!usbDevice.isConnected()) {
            this.log('Device not connected. Please connect the device first.', 'error');
            this.log('If you just connected, try clicking Connect Device again.', 'warning');
            return;
        }

        try {
            this.showProgress(true);
            this.updateProgress(0);

            switch (this.selectedOperation) {
                case 'PAYLOAD':
                    await this.executePayload();
                    break;
                case 'BOOT_BCT':
                    await this.executeBootBCT();
                    break;
                case 'READ_FUSES':
                    await this.executeReadFuses();
                    break;
                case 'MEM_DUMP':
                    await this.executeMemDump();
                    break;
                case 'DUMP_STACK':
                    await this.executeDumpStack();
                    break;
                case 'EMMC_STATUS':
                    await this.executeEMMCStatus();
                    break;
                case 'EMMC_READ':
                    await this.executeEMMCRead();
                    break;
                case 'EMMC_WRITE':
                    await this.executeEMMCWrite();
                    break;
                case 'EMMC_READ_EXT_CSD':
                    await this.executeEMMCReadExtCSD();
                    break;
                case 'EMMC_ERASE':
                    await this.executeEMMCErase();
                    break;
            }

        } catch (error) {
            this.log(`Operation failed: ${error.message}`, 'error');
        } finally {
            this.showProgress(false);
        }
    }

    async executePayload() {
        const entryMode = document.getElementById('entryMode').value;
        const thumbMode = entryMode === 'thumb' ? 1 : 0;

        this.log('Sending RCM payload...', 'info');
        await rcmHandler.sendRCMCommand(thumbMode, this.debugMode);

        // Try hacky get status
        const result = await rcmHandler.hackyGetStatus(BOOTROM_SMASH_LEN);
        if (result.success) {
            this.log('Error: Hacky Get Status finished correctly - stack not smashed', 'error');
        } else {
            this.log('Stack smashed successfully! Payload should be executing.', 'success');
        }
    }

    async executeBootBCT() {
        // Load boot_bct.bin as payload
        this.log('Sending BOOT_BCT payload...', 'info');
        await rcmHandler.sendRCMCommand(1, this.debugMode);

        const result = await rcmHandler.hackyGetStatus(BOOTROM_SMASH_LEN);
        if (result.success) {
            this.log('Error: Hacky Get Status finished correctly', 'error');
        } else {
            this.log('BCT boot initiated.', 'success');
        }
    }

    async executeReadFuses() {
        this.log('Reading fuses...', 'info');
        
        // Use mem_dumper_usb_server.bin as payload
        await rcmHandler.sendRCMCommand(1, this.debugMode);
        
        // Wait for stack smash
        await rcmHandler.hackyGetStatus(BOOTROM_SMASH_LEN);

        // Send dump arguments
        const args = new Uint8Array(8);
        const startLE = this.toLittleEndian32(FUSE_BASE);
        const lenLE = this.toLittleEndian32(FUSE_LEN);
        args.set(startLE, 0);
        args.set(lenLE, 4);

        // WebUSB endpoint numbers don't include direction bit
        await usbDevice.sendBulkTransfer(RCM_EP1_OUT & 0x0F, args);

        // Receive dump
        const dump = await usbDevice.receiveBulkTransfer(RCM_EP1_IN & 0x0F, FUSE_LEN);
        if (dump) {
            this.log(`Fuses dump: ${rcmHandler.toHexString(new Uint8Array(dump.buffer))}`, 'info');
            this.downloadFile(new Uint8Array(dump.buffer), 'fuses.bin');
        }
    }

    async executeMemDump() {
        const startStr = document.getElementById('dumpStart').value;
        const lenStr = document.getElementById('dumpLength').value;

        const start = parseInt(startStr, 16);
        const len = parseInt(lenStr, 16);

        this.log(`Dumping ${len} bytes from 0x${start.toString(16)}...`, 'info');

        await rcmHandler.sendRCMCommand(1, this.debugMode);
        await rcmHandler.hackyGetStatus(BOOTROM_SMASH_LEN);

        const args = new Uint8Array(8);
        const startLE = this.toLittleEndian32(start);
        const lenLE = this.toLittleEndian32(len);
        args.set(startLE, 0);
        args.set(lenLE, 4);

        // WebUSB endpoint numbers don't include direction bit
        await usbDevice.sendBulkTransfer(RCM_EP1_OUT & 0x0F, args);

        const dump = await usbDevice.receiveBulkTransfer(RCM_EP1_IN & 0x0F, len);
        if (dump) {
            this.downloadFile(new Uint8Array(dump.buffer), `mem_dump_0x${start.toString(16)}.bin`);
            this.log('Memory dump complete.', 'success');
        }
    }

    async executeDumpStack() {
        this.log('Dumping stack before smash...', 'info');

        const result = await rcmHandler.hackyGetStatus(BOOTROM_STACK_GAP_LEN);
        if (result.success) {
            this.log(`Stack dump: ${rcmHandler.toHexString(result.data)}`, 'info');
        } else {
            this.log('Stack already smashed or error occurred', 'error');
        }
    }

    async executeEMMCStatus() {
        this.log('Reading eMMC status...', 'info');

        // Send emmc_server.bin as payload
        await rcmHandler.sendRCMCommand(1, this.debugMode);
        await rcmHandler.hackyGetStatus(BOOTROM_SMASH_LEN);

        const status = await emmcHandler.getStatus();
        const formatted = emmcHandler.formatStatus(status);
        this.log(formatted, 'info');

        await emmcHandler.exit();
    }

    async executeEMMCRead() {
        const startStr = document.getElementById('emmcStart').value;
        const numStr = document.getElementById('emmcNumSectors').value;

        const startSector = parseInt(startStr, 16);
        const numSectors = parseInt(numStr, 16);

        this.log(`Reading ${numSectors} sectors from ${startSector}...`, 'info');

        await rcmHandler.sendRCMCommand(1, this.debugMode);
        await rcmHandler.hackyGetStatus(BOOTROM_SMASH_LEN);

        const data = await emmcHandler.readSectors(startSector, numSectors, (done, total) => {
            const percent = (done / total) * 100;
            this.updateProgress(percent);
        });

        this.downloadFile(data, `emmc_read_0x${startSector.toString(16)}.bin`);
        this.log('eMMC read complete.', 'success');

        await emmcHandler.exit();
    }

    async executeEMMCWrite() {
        const startStr = document.getElementById('emmcStart').value;
        const fileInput = document.getElementById('emmcDataFile');

        const startSector = parseInt(startStr, 16);
        const file = fileInput.files[0];

        if (!file) {
            throw new Error('Please select a data file');
        }

        const arrayBuffer = await file.arrayBuffer();
        const data = new Uint8Array(arrayBuffer);

        this.log(`Writing ${data.length} bytes to sector ${startSector}...`, 'info');

        await rcmHandler.sendRCMCommand(1, this.debugMode);
        await rcmHandler.hackyGetStatus(BOOTROM_SMASH_LEN);

        await emmcHandler.writeSectors(startSector, data, (done, total) => {
            const percent = (done / total) * 100;
            this.updateProgress(percent);
        });

        this.log('eMMC write complete.', 'success');

        await emmcHandler.exit();
    }

    async executeEMMCReadExtCSD() {
        this.log('Reading EXT_CSD register...', 'info');

        await rcmHandler.sendRCMCommand(1, this.debugMode);
        await rcmHandler.hackyGetStatus(BOOTROM_SMASH_LEN);

        const extCSD = await emmcHandler.readExtCSD();
        this.log(`EXT_CSD: ${rcmHandler.toHexString(extCSD)}`, 'info');
        this.downloadFile(extCSD, 'ext_csd.bin');

        await emmcHandler.exit();
    }

    async executeEMMCErase() {
        const startStr = document.getElementById('emmcStart').value;
        const endStr = document.getElementById('emmcEnd').value;

        const startSector = parseInt(startStr, 16);
        const endSector = parseInt(endStr, 16);

        this.log(`Erasing sectors ${startSector} to ${endSector}...`, 'info');

        await rcmHandler.sendRCMCommand(1, this.debugMode);
        await rcmHandler.hackyGetStatus(BOOTROM_SMASH_LEN);

        await emmcHandler.eraseSectors(startSector, endSector);
        this.log('eMMC erase complete.', 'success');

        await emmcHandler.exit();
    }

    downloadFile(data, filename) {
        const blob = new Blob([data], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    toLittleEndian32(value) {
        return new Uint8Array([
            value & 0xFF,
            (value >> 8) & 0xFF,
            (value >> 16) & 0xFF,
            (value >> 24) & 0xFF
        ]);
    }
}

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.app = new ShofEL2App();
});
