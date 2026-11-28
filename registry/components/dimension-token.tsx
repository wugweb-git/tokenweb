'use client'

import { MoveDiagonal } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type DimensionTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function DimensionToken({ icon: Icon = MoveDiagonal, ...props }: DimensionTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { DimensionToken, type DimensionTokenProps }
