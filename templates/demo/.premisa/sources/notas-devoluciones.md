# Notas de atención — returns-api

returns-api es la API de devoluciones de una tienda online ficticia de textiles para el hogar. Estas notas describen las devoluciones.

## Devoluciones

El cliente pide devolver un artículo de un pedido ya entregado.
Si pasaron más de 30 días desde la entrega, se rechaza la devolución.
Si el artículo volvió usado o sin etiquetas y no hay defecto, se rechaza la devolución.
Si el motivo es un defecto de fábrica, se acepta y se ofrece cambio o reembolso al mismo medio de pago.

## Arquitectura

Las capas, de fuera hacia dentro, son Tienda y API.
La API recibe la solicitud, aplica las reglas y registra el resultado.
La tienda solo muestra el estado de la devolución. No decide si procede.
La tienda no llama al proveedor de pagos: el reembolso sale de la API.

## Datos

Un pedido identifica la compra, guarda la fecha de entrega y el estado.
Un pedido puede originar varias devoluciones.
Una devolución registra el motivo, el estado y el pedido al que pertenece.

## Calidad

Ningún cambio se integra si los tests no pasan en el commit.
El typecheck tiene que pasar antes de mergear.
