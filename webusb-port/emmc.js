// eMMC Operations Handler
class EMMCHandler {
    constructor() {
        this.chunkBuf = new Uint8Array(EMMC_CHUNK_BYTES);
    }

    async sendCommand(op, startSector, numSectors) {
        const cmd = new Uint8Array(12); // sizeof(struct emmc_cmd_s)
        
        // op (4 bytes)
        cmd[0] = op & 0xFF;
        cmd[1] = (op >> 8) & 0xFF;
        cmd[2] = (op >> 16) & 0xFF;
        cmd[3] = (op >> 24) & 0xFF;
        
        // start_sector (4 bytes)
        cmd[4] = startSector & 0xFF;
        cmd[5] = (startSector >> 8) & 0xFF;
        cmd[6] = (startSector >> 16) & 0xFF;
        cmd[7] = (startSector >> 24) & 0xFF;
        
        // num_sectors (4 bytes)
        cmd[8] = numSectors & 0xFF;
        cmd[9] = (numSectors >> 8) & 0xFF;
        cmd[10] = (numSectors >> 16) & 0xFF;
        cmd[11] = (numSectors >> 24) & 0xFF;

        // WebUSB endpoint numbers don't include direction bit
        const endpoint = RCM_EP1_OUT & 0x0F;
        const result = await usbDevice.sendBulkTransfer(endpoint, cmd);
        if (result < 0) {
            throw new Error('Failed to send eMMC command');
        }
    }

    async getStatus() {
        await this.sendCommand(EMMC_CMD_STATUS, 0, 0);
        
        // WebUSB endpoint numbers don't include direction bit
        const endpoint = RCM_EP1_IN & 0x0F;
        const regs = await usbDevice.receiveBulkTransfer(endpoint, SDMMC4_REG_SIZE);
        if (!regs) {
            throw new Error('Failed to receive register dump');
        }

        return this.parseStatus(new Uint8Array(regs.buffer));
    }

    parseStatus(regs) {
        const r = new Uint32Array(regs.buffer);
        
        return {
            magic: r[0],
            initError: r[1],
            initialized: r[2],
            presentState: r[3],
            clockControl: r[4],
            intStatus: r[5],
            intEnable: r[6],
            capabilities: r[7],
            hostControl: r[8],
            response: [r[9], r[10], r[11], r[12]],
            sector0Result: r[13],
            sector0Error: r[14],
            carClkOutEnbL: r[16],
            carRstDevicesL: r[17],
            carClkSourceSdmmc4: r[18],
            pllPBase: r[35],
            pmcIoDpd2Status: r[19],
            pmcE8: r[36],
            iromIram: r[20],
            iromTable0: r[21],
            iromTable1: r[22],
            capabilities: r[23],
            deviceInitReturn: r[24],
            clockStablePoll: r[25],
            clockStable: r[26],
            clockFinal: r[27],
            clockHctlPwr: r[28],
            presentStateFinal: r[29],
            vendorClkCtrl: r[30],
            vendorMiscCtrl: r[31],
            ocrFirst: r[32],
            ocrLast: r[33],
            cmd1Retries: r[34],
            initResult: r[46],
            errCode: r[49],
            errInt: r[50],
            errPstate: r[51]
        };
    }

    async readSectors(startSector, numSectors, progressCallback) {
        await this.sendCommand(EMMC_CMD_READ, startSector, numSectors);

        const data = new Uint8Array(numSectors * EMMC_SECTOR_SIZE);
        let offset = 0;
        let remaining = numSectors;

        while (remaining > 0) {
            const batch = Math.min(remaining, EMMC_CHUNK_SECTORS);
            const batchBytes = batch * EMMC_SECTOR_SIZE;

            // WebUSB endpoint numbers don't include direction bit
            const chunk = await usbDevice.receiveBulkTransfer(RCM_EP1_IN & 0x0F, batchBytes);
            if (!chunk) {
                throw new Error(`USB receive failed at sector ${startSector + (numSectors - remaining)}`);
            }

            data.set(new Uint8Array(chunk.buffer), offset);
            offset += batchBytes;
            remaining -= batch;

            if (progressCallback) {
                progressCallback(numSectors - remaining, numSectors);
            }
        }

        return data;
    }

    async writeSectors(startSector, data, progressCallback) {
        const numSectors = Math.floor(data.length / EMMC_SECTOR_SIZE);
        
        await this.sendCommand(EMMC_CMD_WRITE, startSector, numSectors);

        let offset = 0;
        let remaining = numSectors;

        while (remaining > 0) {
            const batch = Math.min(remaining, EMMC_CHUNK_SECTORS);
            const batchBytes = batch * EMMC_SECTOR_SIZE;

            const chunk = data.subarray(offset, offset + batchBytes);
            // WebUSB endpoint numbers don't include direction bit
            const result = await usbDevice.sendBulkTransfer(RCM_EP1_OUT & 0x0F, chunk);
            if (result < 0) {
                throw new Error(`USB send failed at sector ${startSector + (numSectors - remaining)}`);
            }

            offset += batchBytes;
            remaining -= batch;

            if (progressCallback) {
                progressCallback(numSectors - remaining, numSectors);
            }
        }

        // Receive write status
        // WebUSB endpoint numbers don't include direction bit
        const statusData = await usbDevice.receiveBulkTransfer(RCM_EP1_IN & 0x0F, 4);
        if (!statusData) {
            throw new Error('Failed to receive write status');
        }

        const status = new Uint32Array(statusData.buffer)[0];
        if (status !== 0) {
            throw new Error(`eMMC write failed with status 0x${status.toString(16)}`);
        }

        return 0;
    }

    async readExtCSD() {
        await this.sendCommand(EMMC_CMD_READ_EXT_CSD, 0, 0);

        // WebUSB endpoint numbers don't include direction bit
        const data = await usbDevice.receiveBulkTransfer(RCM_EP1_IN & 0x0F, 512);
        if (!data) {
            throw new Error('Failed to receive EXT_CSD data');
        }

        return new Uint8Array(data.buffer);
    }

    async eraseSectors(startSector, endSector) {
        await this.sendCommand(EMMC_CMD_ERASE, startSector, endSector);

        // WebUSB endpoint numbers don't include direction bit
        const statusData = await usbDevice.receiveBulkTransfer(RCM_EP1_IN & 0x0F, 4);
        if (!statusData) {
            throw new Error('Failed to receive erase status');
        }

        const status = new Uint32Array(statusData.buffer)[0];
        if (status !== 0) {
            throw new Error(`eMMC erase failed with status 0x${status.toString(16)}`);
        }

        return 0;
    }

    async exit() {
        await this.sendCommand(EMMC_CMD_EXIT, 0, 0);
    }

    formatStatus(status) {
        let output = '';
        
        output += `\n--- Payload Status ---\n`;
        output += `  Magic:         0x${status.magic.toString(16).padStart(8, '0')} ${status.magic === 0xCAFE0000 ? '(OK)' : '(BAD!)'}\n`;
        output += `  Init Error:    0x${status.initError.toString(16).padStart(8, '0')} ${status.initError === 0 ? '(none)' : (status.initError === 0xD0000001 && status.initialized) ? '(clock warning - but init OK!)' : '(FAILED)'}\n`;
        output += `  Initialized:   ${status.initialized}\n`;

        output += `\n--- SDHCI Registers ---\n`;
        output += `  PRESENT_STATE:  0x${status.presentState.toString(16).padStart(8, '0')}\n`;
        output += `  CLOCK_CONTROL:  0x${status.clockControl.toString(16).padStart(4, '0')}\n`;
        output += `  INT_STATUS:    0x${status.intStatus.toString(16).padStart(8, '0')}\n`;
        output += `  INT_ENABLE:    0x${status.intEnable.toString(16).padStart(8, '0')}\n`;
        output += `  CAPABILITIES:  0x${status.capabilities.toString(16).padStart(8, '0')}\n`;
        output += `  HOST_CONTROL:  0x${status.hostControl.toString(16).padStart(8, '0')}\n`;
        output += `  RESPONSE[0-3]:  0x${status.response[0].toString(16).padStart(8, '0')} 0x${status.response[1].toString(16).padStart(8, '0')} 0x${status.response[2].toString(16).padStart(8, '0')} 0x${status.response[3].toString(16).padStart(8, '0')}\n`;

        const ps = status.presentState;
        const clk = status.clockControl;
        
        output += `\n--- Status Decode ---\n`;
        output += `  Card Inserted:     ${(ps & SDHCI_CARD_INSERTED) ? 'YES' : 'NO'}\n`;
        output += `  CMD Inhibit:       ${(ps & SDHCI_CMD_INHIBIT) ? 'YES (busy)' : 'NO (ready)'}\n`;
        output += `  DAT Inhibit:       ${(ps & SDHCI_DAT_INHIBIT) ? 'YES (busy)' : 'NO (ready)'}\n`;
        output += `  Int Clock Enabled: ${(clk & 0x0001) ? 'YES' : 'NO'}\n`;
        output += `  Int Clock Stable:  ${(clk & 0x0002) ? 'YES' : 'NO'}\n`;
        output += `  SD Clock Enabled:  ${(clk & 0x0004) ? 'YES' : 'NO'}\n`;
        output += `  Clock Divider:     ${(clk >> 8) & 0xFF}\n`;

        output += `\n--- Sector 0 Read ---\n`;
        output += `  Result: 0x${status.sector0Result.toString(16).padStart(8, '0')} ${status.sector0Result === 0 ? '(OK)' : status.sector0Result === 0xCAFE0001 ? '(skipped - not initialized)' : '(FAILED)'}\n`;

        output += `\n--- RESULT ---\n`;
        output += `  ${status.initResult >= 5 ? '=== FULLY INITIALIZED! ===' : status.initResult === 4 ? 'CMD2 OK (CMD3/7/16 failed)' : status.initResult === 3 ? 'CMD1 OK (CMD2+ failed)' : status.initResult === 2 ? 'CMD0 OK (CMD1 failed)' : status.initResult === 1 ? 'Clock stable (CMD0 failed)' : 'Clock unstable'}\n`;

        return output;
    }
}

// Global eMMC handler instance
const emmcHandler = new EMMCHandler();
