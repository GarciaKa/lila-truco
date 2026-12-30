declare module "*.css";
declare module "*.webp" {
  const src: string;
  export default src;
}
declare module "*.png" {
  const src: string;
  export default src;
}
declare module "*.jpg" {
  const src: string;
  export default src;
}
declare module "qrcode" {
  const QRCode: {
    toDataURL: (
      text: string,
      options?: { width?: number; margin?: number; color?: { dark?: string; light?: string } },
    ) => Promise<string>;
  };
  export default QRCode;
}
