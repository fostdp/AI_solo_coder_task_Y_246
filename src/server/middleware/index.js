const logger = require('../utils/logger');

function errorHandler(err, req, res, next) {
  logger.error('请求错误', {
    url: req.url,
    method: req.method,
    error: err.message,
    stack: err.stack
  });

  const statusCode = err.statusCode || 500;
  const response = {
    success: false,
    error: {
      code: err.code || 'INTERNAL_ERROR',
      message: err.message || '服务器内部错误',
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    },
    timestamp: new Date().toISOString()
  };

  res.status(statusCode).json(response);
}

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `路由 ${req.method} ${req.url} 不存在`
    },
    timestamp: new Date().toISOString()
  });
}

function validateRequest(schema) {
  return (req, res, next) => {
    if (schema.body && !validateSchema(req.body, schema.body)) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: '请求体参数验证失败',
          details: schema.body
        },
        timestamp: new Date().toISOString()
      });
    }

    if (schema.params && !validateSchema(req.params, schema.params)) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: '路径参数验证失败'
        },
        timestamp: new Date().toISOString()
      });
    }

    if (schema.query && !validateSchema(req.query, schema.query)) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: '查询参数验证失败'
        },
        timestamp: new Date().toISOString()
      });
    }

    next();
  };
}

function validateSchema(data, schema) {
  for (const [key, rules] of Object.entries(schema)) {
    const value = data[key];

    if (rules.required && (value === undefined || value === null || value === '')) {
      return false;
    }

    if (value === undefined || value === null) continue;

    if (rules.type) {
      const types = {
        string: v => typeof v === 'string',
        number: v => typeof v === 'number' || !isNaN(parseFloat(v)),
        integer: v => Number.isInteger(parseFloat(v)),
        boolean: v => typeof v === 'boolean',
        array: v => Array.isArray(v),
        object: v => typeof v === 'object' && !Array.isArray(v)
      };
      if (types[rules.type] && !types[rules.type](value)) {
        return false;
      }
    }

    if (rules.min !== undefined && Number(value) < rules.min) return false;
    if (rules.max !== undefined && Number(value) > rules.max) return false;
    if (rules.enum && !rules.enum.includes(value)) return false;
  }
  return true;
}

function responseHandler(req, res, next) {
  res.sendSuccess = (data, message = '操作成功') => {
    res.json({
      success: true,
      data,
      message,
      timestamp: new Date().toISOString()
    });
  };

  res.sendError = (statusCode, code, message) => {
    res.status(statusCode).json({
      success: false,
      error: { code, message },
      timestamp: new Date().toISOString()
    });
  };

  res.sendPaginated = (data, page, pageSize, total) => {
    res.json({
      success: true,
      data,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize)
      },
      timestamp: new Date().toISOString()
    });
  };

  next();
}

function corsHandler(req, res, next) {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
}

module.exports = {
  errorHandler,
  notFoundHandler,
  validateRequest,
  responseHandler,
  corsHandler
};
