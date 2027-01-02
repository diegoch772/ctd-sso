import { Type, type TSchema } from 'typebox';

const header = {
  appId: Type.String(),
  servicio: Type.String(),
  secuencia: Type.String(),
  status: Type.Integer(),
  codigoApp: Type.String(),
  mensaje: Type.String(),
  fecha: Type.String({ format: 'date-time' }),
  codigoSeguimiento: Type.String({ format: 'uuid' }),
};

export const successEnvelopeDto = <Data extends TSchema>(data: Data) =>
  Type.Object({ ...header, data, error: Type.Null() });

export const errorEnvelopeDto = <Failure extends TSchema>(error: Failure) =>
  Type.Object({ ...header, data: Type.Null(), error });
