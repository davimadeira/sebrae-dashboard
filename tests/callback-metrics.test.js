import test from 'node:test';
import assert from 'node:assert/strict';
import { callbackMetrics } from '../api/_callbackMetrics.js';

const headers = ['Direção', 'Total de conversas', 'ID de conversa', 'Usuários', 'Tipo de mídia', 'Finalização', 'ANI', 'DNIS'];
const callbackHeaders = ['ID da chamada original', 'Status do callback', 'Quantidade de tentativas', 'Tentativas com conversa', 'IDs dos retornos'];
const noCallbacks = [callbackHeaders];

test('usa a tabulação para elegíveis e conta todas as saídas SIP + DNIS', () => {
  const metrics = callbackMetrics([headers,
    ['Entrada', '00:00:00', 'e1', '', 'voz', 'Queda de ligação', 'tel:+55', 'tel:100'],
    ['Entrada', '00:00:00', 'e2', '', 'voz', 'ERRO SISTÊMICO', 'tel:+55', 'tel:101'],
    ['Entrada', '00:02:00', 'n1', 'Ana', 'voz', 'Atendimento concluído', 'tel:+55', 'tel:102'],
    ['Saída', '00:01:00', 's1', 'Ana', 'voz', '', 'sip:callback-1', 'tel:200'],
    ['Saída', '00:00:00', 's2', 'Ana', 'voz', '', 'sip:callback-2', 'tel:201'],
    ['Saída', '', 's3', 'Ana', 'voz', '', 'sip:callback-3', 'tel:202'],
    ['Saída', '00:02:00', 'x', 'Ana', 'voz', '', 'tel:+55', 'tel:203'],
  ], [callbackHeaders,
    ['e1', 'Sucesso', '1', '1', 's1'],
    ['e2', 'Insucesso', '1', '0', 's2'],
    ['n1', 'Sucesso', '1', '1', 's3'],
  ], [], undefined, undefined, new Map([['e1', true], ['e2', false], ['n1', true]]));
  assert.equal(metrics.eligible, 2);
  assert.equal(metrics.performed, 3);
  assert.equal(metrics.success, 1);
  assert.equal(metrics.failed, 2);
  assert.equal(metrics.pending, 0);
  assert.equal(metrics.unique, 3);
  assert.equal(metrics.finished, 1); // atendidas únicas menos elegíveis
  assert.equal(metrics.potential, 2); // finalizadas mais callbacks com sucesso
  assert.equal(metrics.received, null); // recebidas vêm dos arquivos diários do Drive
  assert.equal(metrics.successRate, 1 / 3);
});

test('potencial soma finalizadas e callbacks com sucesso', () => {
  const metrics = callbackMetrics([headers,
    ['Entrada', '00:01:00', 't1', 'Ana', 'voz', 'Teste de atendimento', 'tel:+55', 'tel:100'],
    ['Entrada', '00:01:00', 'n1', 'Ana', 'voz', 'Atendimento concluído', 'tel:+55', 'tel:101'],
  ], noCallbacks);
  assert.equal(metrics.finished, 2);
  assert.equal(metrics.potential, 2);
});

test('aceita todas as tabulações elegíveis apenas na entrada e separa Entrada/Saída', () => {
  const metrics = callbackMetrics([headers,
    ['Entrada', '', 'a', '', 'voz', 'Ligação muda', 'tel:+55', 'tel:100'],
    ['Entrada', '', 'b', '', 'voz', 'Ligação muda/caída', 'tel:+55', 'tel:101'],
    ['Entrada', '', 'c', '', 'voz', 'Falta de interação', 'tel:+55', 'tel:102'],
    ['Entrada/Saída', '00:01:00', 'd', 'Ana', 'voz', 'Queda de ligação', 'sip:callback', 'tel:103'],
  ], [callbackHeaders, ['a', 'Sucesso', '2', '1', 'd']], [], undefined, undefined, new Map([['a', true]]));
  assert.equal(metrics.eligible, 3);
  assert.equal(metrics.mixed, 1);
  assert.equal(metrics.performed, 1);
  assert.equal(metrics.success, 1);
  assert.equal(metrics.finished, 0);
  assert.equal(metrics.potential, 1);
});

test('reconhece tabulação elegível dentro de finalizações compostas e sem acentos', () => {
  const metrics = callbackMetrics([headers,
    ['Entrada', '', 'a', '', 'voz', 'Portal sebrae;erro sistemico', 'tel:+55', 'tel:100'],
    ['Entrada', '', 'b', '', 'voz', 'Outro;FALTA DE INTERACAO', 'tel:+55', 'tel:101'],
    ['Entrada', '', 'c', '', 'voz', 'Ligação muda/caída;Portal', 'tel:+55', 'tel:102'],
    ['Entrada', '', 'd', '', 'voz', 'Portal;queda de ligacao', 'tel:+55', 'tel:103'],
    ['Saída', '', 'e', '', 'voz', 'Portal;erro sistêmico', 'tel:+55', 'tel:104'],
    ['Entrada', '', 'f', '', 'chat', 'Erro sistêmico', 'tel:+55', 'tel:105'],
  ], noCallbacks);
  assert.equal(metrics.eligible, 4);
  assert.equal(metrics.unique, 4);
  assert.equal(metrics.finished, 0);
});

test('conta todas as combinações válidas de SIP + DNIS', () => {
  const metrics = callbackMetrics([headers,
    ['Entrada', '', 'a', 'Ana', 'voz', 'Erro sistêmico', 'tel:100', 'tel:900'],
    ['Entrada', '', 'b', 'Bia', 'voz', 'Ligação muda', 'tel:200', 'tel:900'],
    ['Entrada', '', 'n', 'Caio', 'voz', 'Atendimento concluído', 'tel:300', 'tel:900'],
    ['Saída', '00:01:00', 'ra', 'Ana', 'voz', '', 'sip:ana', 'tel:901'],
    ['Saída', '00:00:00', 'rb', 'Bia', 'voz', '', 'sip:bia', 'tel:902'],
    ['Saída', '2', 'rn', 'Caio', 'voz', '', 'sip:caio', 'tel:903'],
  ], [callbackHeaders,
    ['a', 'Sucesso', '3', '1', 'ra'],
    ['a', 'Sucesso', '3', '1', 'ra'],
    ['b', 'Insucesso', '2', '0', 'rb'],
    ['n', 'Sucesso', '1', '1', 'rn'],
  ], [], undefined, undefined, new Map([['a', true], ['b', false], ['n', true]]));
  assert.equal(metrics.performed, 3);
  assert.equal(metrics.success, 2);
  assert.equal(metrics.failed, 1);
});

test('classifica sucesso pelo Total de conversas e não pelo status da aba Callbacks', () => {
  const metrics = callbackMetrics([headers,
    ['Entrada', '', 'a', 'Ana', 'voz', 'Erro sistêmico', 'tel:100', 'tel:900'],
    ['Entrada', '', 'b', 'Bia', 'voz', 'Ligação muda', 'tel:200', 'tel:901'],
    ['Entrada', '', 'c', 'Caio', 'voz', 'Queda de ligação', 'tel:300', 'tel:902'],
    ['Saída', '', 'ra', 'Ana', 'voz', '', 'sip:ana', 'tel:910'],
    ['Saída', '00:00:00.000', 'rb', 'Bia', 'voz', '', 'sip:bia', 'tel:911'],
    ['Saída', '00:00:00.001', 'rc', 'Caio', 'voz', '', 'sip:caio', 'tel:912'],
  ], [callbackHeaders,
    ['a', 'Sucesso', '0', '0', 'ra'],
    ['b', 'Sucesso', '1', '0', 'rb'],
    ['c', 'Insucesso', '2', '1', 'rc'],
  ], [], undefined, undefined, new Map([['a', false], ['b', false], ['c', true]]));
  assert.equal(metrics.performed, 3);
  assert.equal(metrics.success, 1);
  assert.equal(metrics.failed, 2);
  assert.equal(metrics.pending, 0);
});

test('callback realizado conta uma vez por combinação de SIP + DNIS', () => {
  const metrics = callbackMetrics([headers,
    ['Entrada', '', 'e1', 'Ana', 'voz', 'Erro sistêmico', 'tel:100', 'tel:900'],
    ['Saída', '', 'r1', 'Ana', 'voz', '', 'sip:ana', 'tel:+55 11 99999-0000'],
    ['Saída', '00:00:00.001', 'r2', 'Ana', 'voz', '', 'sip:ana', 'tel:5511999990000'],
    ['Saída', '', 'r3', 'Ana', 'voz', '', 'sip:bia', 'tel:5511999990000'],
    ['Saída', '', 'r4', 'Ana', 'voz', '', 'sip:ana', 'tel:5511888880000'],
    ['Saída', '', 'r5', 'Bia', 'voz', '', 'sip:ana', 'tel:5511999990000'],
  ], [callbackHeaders,
    ['e1', 'Sucesso', '5', '1', 'r1 | r2 | r3 | r4 | r5'],
  ], [], undefined, undefined, new Map([['e1', true]]));
  assert.equal(metrics.performed, 3);
  assert.equal(metrics.success, 1);
  assert.equal(metrics.failed, 2);
});

test('considera saída válida mesmo sem origem elegível vinculada', () => {
  const metrics = callbackMetrics([headers,
    ['Saída', '1', 'a', 'Ana', 'voz', '', 'sip:ana', 'tel:55110000'],
    ['Saída', '1', 'b', 'Ana', 'voz', '', 'tel:ana', 'tel:55110001'],
    ['Saída', '1', 'c', 'Ana', 'voz', '', 'sip:ana', '55110002'],
    ['Entrada', '1', 'd', 'Ana', 'voz', '', 'sip:ana', 'tel:55110003'],
  ], noCallbacks);
  assert.equal(metrics.performed, 1);
  assert.equal(metrics.success, 1);
});

test('base vazia mantém contagens zeradas e taxas indefinidas', () => {
  const metrics = callbackMetrics([headers], noCallbacks);
  assert.equal(metrics.received, null);
  assert.equal(metrics.finished, 0);
  assert.equal(metrics.performedRate, null);
  assert.equal(metrics.successRate, null);
});

test('estrutura ausente exige revisão', () => {
  assert.throws(() => callbackMetrics([['Direção']], noCallbacks), { statusCode: 409 });
  assert.doesNotThrow(() => callbackMetrics([headers], []));
});
