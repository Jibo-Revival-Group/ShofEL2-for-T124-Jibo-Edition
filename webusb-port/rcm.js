// RCM Command Builder and Handler
class RCMHandler {
    constructor() {
        this.intermezzoData = null;
        this.payloadData = null;
    }

    setIntermezzo(data) {
        this.intermezzoData = new Uint8Array(data);
    }

    setPayload(data) {
        this.payloadData = new Uint8Array(data);
    }

    getPayloadAftLen() {
        if (!this.payloadData) return -1;
        
        const payloadSize = this.payloadData.length;
        if (payloadSize > MAX_PAYLOAD_FILE_SIZE) {
            console.error(`Payload file exceeds max payload size: ${MAX_PAYLOAD_FILE_SIZE} bytes`);
            return -1;
        }

        let payloadAftLen = 0;
        if (payloadSize > MAX_PAYLOAD_BEF_SIZE) {
            payloadAftLen = payloadSize - MAX_PAYLOAD_BEF_SIZE;
        }
        
        return payloadAftLen;
    }

    buildRCMCommand(thumbMode = 1) {
        if (!this.intermezzoData) {
            throw new Error('Intermezzo data not loaded');
        }
        if (!this.payloadData) {
            throw new Error('Payload data not loaded');
        }

        const payloadAftLen = this.getPayloadAftLen();
        if (payloadAftLen < 0) {
            throw new Error('Invalid payload length');
        }

        const rcmCmdBufLen = RCM_CMD_BUF_PAYLOAD_CONT + payloadAftLen;
        let padding = 0x1000 - (rcmCmdBufLen % 0x1000);
        let nWrites = Math.floor((rcmCmdBufLen + padding) / 0x1000);
        
        if (nWrites % 2 === 0) {
            padding += 0x1000;
        }

        const totalLen = rcmCmdBufLen + padding;
        const rcmCmdBuf = new Uint8Array(totalLen);

        // Copy intermezzo
        if (this.intermezzoData.length > INTERMEZZO_LEN) {
            throw new Error('Intermezzo file exceeds max intermezzo size');
        }
        rcmCmdBuf.set(this.intermezzoData, RCM_CMD_BUF_INTERMEZZO_START);

        // Copy payload (before part)
        const payloadBefLen = Math.min(this.payloadData.length, MAX_PAYLOAD_BEF_SIZE);
        rcmCmdBuf.set(this.payloadData.subarray(0, payloadBefLen), RCM_CMD_BUF_PAYLOAD_START);

        // Copy payload (after part)
        if (payloadAftLen > 0) {
            rcmCmdBuf.set(
                this.payloadData.subarray(MAX_PAYLOAD_BEF_SIZE),
                RCM_CMD_BUF_PAYLOAD_CONT
            );
        }

        // Write length variables (little-endian)
        const payloadBefLenLE = this.toLittleEndian32(payloadBefLen);
        const payloadAftLenLE = this.toLittleEndian32(payloadAftLen);
        
        rcmCmdBuf.set(payloadBefLenLE, RCM_CMD_BUF_PAYLOAD_BEF_LENVAR);
        rcmCmdBuf.set(payloadAftLenLE, RCM_CMD_BUF_PAYLOAD_AFT_LENVAR);

        // Write RCM command length
        const rcmCmdLenLE = this.toLittleEndian32(RCM_CMD_LEN);
        rcmCmdBuf.set(rcmCmdLenLE, 0);

        // Write payload entry address
        const payloadEntryLE = this.toLittleEndian32(BOOTROM_PAYLOAD_ENTRY | 0x1);
        rcmCmdBuf.set(payloadEntryLE, RCM_CMD_BUF_MEMCPY_RET_ADD);

        // Write thumb mode
        const thumbModeLE = this.toLittleEndian32(thumbMode);
        rcmCmdBuf.set(thumbModeLE, RCM_CMD_BUF_PAYLOAD_THUMB_MODE);

        return rcmCmdBuf;
    }

    async sendRCMCommand(thumbMode = 1, debug = false) {
        if (!usbDevice.isConnected()) {
            throw new Error('USB device not connected');
        }

        const rcmCmdBuf = this.buildRCMCommand(thumbMode);
        
        if (debug) {
            console.log(`[RCM] Sending ${rcmCmdBuf.length} bytes via USB bulk transfer`);
        }

        // WebUSB endpoint numbers don't include direction bit
        const endpoint = RCM_EP1_OUT & 0x0F;
        const result = await usbDevice.sendBulkTransfer(endpoint, rcmCmdBuf);
        
        if (result < 0) {
            throw new Error('USB bulk transfer failed');
        }

        if (debug) {
            console.log('[RCM] USB bulk transfer successful');
        }

        return 0;
    }

    async readChipID(debug = false) {
        if (!usbDevice.isConnected()) {
            throw new Error('USB device not connected');
        }

        const chipIdBuf = new Uint8Array(RCM_CHIP_ID_LEN);
        // WebUSB endpoint numbers don't include direction bit
        const endpoint = RCM_EP1_IN & 0x0F;
        const result = await usbDevice.receiveBulkTransfer(endpoint, RCM_CHIP_ID_LEN);
        
        if (!result) {
            throw new Error('Failed to read Chip ID');
        }

        if (debug) {
            console.log('Chip ID:', this.toHexString(result));
        }

        return result;
    }

    async clearHalt() {
        // WebUSB doesn't have a direct equivalent to ioctl USBDEVFS_CLEAR_HALT
        // This is typically handled automatically by the browser
        return 0;
    }

    async hackyGetStatus(length = BOOTROM_SMASH_LEN) {
        if (!usbDevice.isConnected()) {
            throw new Error('USB device not connected');
        }

        try {
            const data = await usbDevice.receiveControlTransfer(
                USB_CTRL_TYPE_VENDOR,
                USB_CTRL_RECIPIENT_DEVICE,
                USB_CTRL_GET_STATUS,
                0,
                0,
                length
            );

            if (data) {
                return { success: true, data: new Uint8Array(data.buffer) };
            }
        } catch (error) {
            // Expected to fail when stack is smashed
            return { success: false, error: error.message };
        }

        return { success: false, error: 'Unknown error' };
    }

    toLittleEndian32(value) {
        return new Uint8Array([
            value & 0xFF,
            (value >> 8) & 0xFF,
            (value >> 16) & 0xFF,
            (value >> 24) & 0xFF
        ]);
    }

    fromLittleEndian32(bytes, offset = 0) {
        return bytes[offset] |
               (bytes[offset + 1] << 8) |
               (bytes[offset + 2] << 16) |
               (bytes[offset + 3] << 24);
    }

    toHexString(data) {
        return Array.from(data)
            .map(b => '0x' + b.toString(16).padStart(2, '0'))
            .join(' ');
    }
}

// Global RCM handler instance
const rcmHandler = new RCMHandler();
