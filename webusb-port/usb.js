// USB Wrapper for WebUSB API
class USBDevice {
    constructor() {
        this.device = null;
        this.interface = null;
        this.endpointIn = null;
        this.endpointOut = null;
    }

    async connect() {
        try {
            // Check if device is already connected
            if (this.device) {
                try {
                    await this.disconnect();
                } catch (e) {
                    console.log('Could not disconnect previous device:', e);
                }
            }

            // First try to get already-permitted devices
            const devices = await navigator.usb.getDevices();
            const permittedDevice = devices.find(d => 
                d.vendorId === JETSON_TK1_VID || 
                d.vendorId === SHIELD_TK1_VID || 
                d.vendorId === JIBO_TK1_VID
            );

            if (permittedDevice) {
                console.log('Found already-permitted device:', permittedDevice);
                this.device = permittedDevice;
            } else {
                // Request device with any of the supported T124 VID/PID pairs
                this.device = await navigator.usb.requestDevice({
                    filters: [
                        { vendorId: JETSON_TK1_VID, productId: JETSON_TK1_PID },
                        { vendorId: SHIELD_TK1_VID, productId: SHIELD_TK1_PID },
                        { vendorId: JIBO_TK1_VID, productId: JIBO_TK1_PID }
                    ]
                });
            }

            try {
                await this.device.open();
            } catch (openError) {
                // If opening fails on a permitted device, try requesting fresh
                if (permittedDevice && openError.message.includes('Access denied')) {
                    console.log('Failed to open permitted device, requesting fresh...');
                    this.device = await navigator.usb.requestDevice({
                        filters: [
                            { vendorId: JETSON_TK1_VID, productId: JETSON_TK1_PID },
                            { vendorId: SHIELD_TK1_VID, productId: SHIELD_TK1_PID },
                            { vendorId: JIBO_TK1_VID, productId: JIBO_TK1_PID }
                        ]
                    });
                    await this.device.open();
                } else {
                    throw openError;
                }
            }
            
            // Try to select configuration, some devices may only have one
            try {
                await this.device.selectConfiguration(1);
            } catch (e) {
                console.log('Could not select configuration 1, device may already be configured');
            }
            
            await this.device.claimInterface(0);

            // Find endpoints - use the known RCM endpoints
            // WebUSB endpoint numbers don't include the direction bit
            this.endpointIn = 0x01;  // EP1 IN (direction handled by transferIn)
            this.endpointOut = 0x01; // EP1 OUT

            console.log(`Endpoints - IN: ${this.endpointIn}, OUT: ${this.endpointOut}`);

            return true;
        } catch (error) {
            console.error('USB connection error:', error);
            this.device = null;
            throw error;
        }
    }

    async disconnect() {
        if (this.device) {
            try {
                // Release interface if claimed
                if (this.device.configuration && this.device.configuration.interfaces) {
                    try {
                        await this.device.releaseInterface(0);
                    } catch (e) {
                        console.log('Could not release interface (may not be claimed):', e);
                    }
                }
                await this.device.close();
            } catch (error) {
                console.error('USB disconnect error:', error);
            }
            this.device = null;
            this.interface = null;
            this.endpointIn = null;
            this.endpointOut = null;
        }
    }

    async sendBulkTransfer(endpoint, data) {
        if (!this.device) {
            throw new Error('Device not connected');
        }

        try {
            await this.device.transferOut(endpoint, data);
            return 0;
        } catch (error) {
            console.error('Bulk transfer error:', error);
            return -1;
        }
    }

    async receiveBulkTransfer(endpoint, length) {
        if (!this.device) {
            throw new Error('Device not connected');
        }

        try {
            const result = await this.device.transferIn(endpoint, length);
            return result.data;
        } catch (error) {
            console.error('Bulk receive error:', error);
            return null;
        }
    }

    async sendControlTransfer(requestType, recipient, request, value, index, data) {
        if (!this.device) {
            throw new Error('Device not connected');
        }

        try {
            await this.device.controlTransferOut(
                { requestType, recipient, request, value, index },
                data
            );
            return 0;
        } catch (error) {
            console.error('Control transfer error:', error);
            return -1;
        }
    }

    async receiveControlTransfer(requestType, recipient, request, value, index, length) {
        if (!this.device) {
            throw new Error('Device not connected');
        }

        try {
            const result = await this.device.controlTransferIn(
                { requestType, recipient, request, value, index },
                length
            );
            return result.data;
        } catch (error) {
            console.error('Control receive error:', error);
            return null;
        }
    }

    isConnected() {
        return this.device !== null;
    }

    getDeviceName() {
        if (!this.device) return 'Unknown';
        return this.device.productName || `VID:0x${this.device.vendorId.toString(16).padStart(4, '0')} PID:0x${this.device.productId.toString(16).padStart(4, '0')}`;
    }
}

// Global USB device instance
const usbDevice = new USBDevice();
