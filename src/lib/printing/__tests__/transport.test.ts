import { expect, it, vi } from 'vitest';
import { printerService } from '../printer-service';

// Give each test its own device handles and write queue.
function device(handles: Record<string, unknown>) {
  return Object.assign(Object.create(printerService), handles) as typeof printerService;
}

it('checks USB status and byte count before reporting success', async () => {
  const transferOut = vi.fn()
    .mockResolvedValueOnce({ status: 'stall', bytesWritten: 2 })
    .mockResolvedValueOnce({ status: 'ok', bytesWritten: 1 })
    .mockResolvedValueOnce({ status: 'ok', bytesWritten: 2 });
  const printer = device({ usbDevice: { opened: true, transferOut }, usbEndpointNumber: 3 });
  const receipt = new Uint8Array([27, 64]);
  expect(await printer.sendRawBytes(receipt)).toBe(false);
  expect(await printer.sendRawBytes(receipt)).toBe(false);
  expect(await printer.sendRawBytes(receipt)).toBe(true);
  expect(transferOut).toHaveBeenCalledWith(3, receipt);
});

it('serializes Bluetooth receipts, including the final partial chunk', async () => {
  const chunks: number[][] = [];
  const printer = device({
    bluetoothDevice: { gatt: { connected: true } },
    bluetoothCharacteristic: {
      properties: { writeWithoutResponse: true },
      writeValueWithoutResponse: async (bytes: Uint8Array) => chunks.push([bytes[0], bytes.length]),
    },
  });
  const results = await Promise.all([printer.sendRawBytes(new Uint8Array(257).fill(1)),
    printer.sendRawBytes(new Uint8Array(3).fill(2))]);
  expect(results).toEqual([true, true]);
  expect(chunks).toEqual([[1, 128], [1, 128], [1, 1], [2, 3]]);
});

it('does not duplicate failed writes or block the next queued job', async () => {
  const writeValue = vi.fn().mockRejectedValueOnce(new Error('Disconnected')).mockResolvedValueOnce(undefined);
  const printer = device({
    bluetoothDevice: { gatt: { connected: true } }, bluetoothCharacteristic: { writeValue },
  });
  await expect(printer.sendRawBytes(new Uint8Array([1]))).rejects.toThrow('Disconnected');
  expect(await printer.sendRawBytes(new Uint8Array([2]))).toBe(true);
  expect(writeValue).toHaveBeenCalledTimes(2);
});

it('does not reroute a queued document to another device', async () => {
  const transferOut = vi.fn();
  const printer = device({ usbDevice: { opened: true, transferOut }, usbEndpointNumber: 1 });
  const job = printer.sendRawBytes(new Uint8Array([1]));
  Object.assign(printer, { usbDevice: { opened: true, transferOut } });
  expect(await job).toBe(false);
  expect(transferOut).not.toHaveBeenCalled();
});

it('does not redirect a disconnected Bluetooth job to USB', async () => {
  const transferOut = vi.fn();
  const printer = device({
    bluetoothCharacteristic: {}, bluetoothDevice: { gatt: { connected: false } },
    usbDevice: { opened: true, transferOut }, usbEndpointNumber: 1,
  });
  expect(await printer.sendRawBytes(new Uint8Array([1]))).toBe(false);
  expect(transferOut).not.toHaveBeenCalled();
});
